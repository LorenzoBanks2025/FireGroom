import { and, desc, eq, lt, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bookings, clients, promoCodes } from '../db/schema.ts';
import { normalizePromoCode, type PromoRule } from './promo.ts';

/** The database side of promo codes. The rules stay in src/lib/promo.ts. */

type PromoRow = typeof promoCodes.$inferSelect;

function toRule(row: PromoRow): PromoRule {
  return {
    code: row.code,
    label: row.label,
    kind: row.kind === 'amount' ? 'amount' : 'percent',
    value: row.value,
    minTotalCents: row.minTotalCents,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    maxUses: row.maxUses,
    uses: row.uses,
    audience: row.audience === 'new_clients' ? 'new_clients' : 'all',
    active: row.active,
  };
}

export interface PromoRecord extends PromoRule {
  id: number;
  createdAt: string;
}

export async function findPromo(rawCode: unknown): Promise<PromoRecord | null> {
  const code = normalizePromoCode(rawCode);
  if (!code) return null;
  const [row] = await db.select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
  if (!row) return null;
  return { id: row.id, createdAt: row.createdAt.toISOString(), ...toRule(row) };
}

export async function listPromos(): Promise<PromoRecord[]> {
  const rows = await db.select().from(promoCodes).orderBy(desc(promoCodes.id));
  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    ...toRule(row),
  }));
}

export interface PromoInput {
  id?: number;
  code?: string;
  label?: string;
  kind?: string;
  value?: number;
  minTotalCents?: number;
  startsAt?: string | null;
  endsAt?: string | null;
  maxUses?: number;
  audience?: string;
  active?: boolean;
}

function dateOrNull(value: string | null | undefined): Date | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time);
}

function wholeNumber(value: unknown, fallback = 0): number {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? number : fallback;
}

/**
 * Creates or updates one code. Returns the row, or an error sentence the admin
 * can read. A duplicate code is reported instead of overwriting another code.
 */
export async function savePromo(
  input: PromoInput,
): Promise<{ ok: true; promo: PromoRecord } | { ok: false; error: string }> {
  const code = normalizePromoCode(input.code);
  if (code.length < 3) {
    return { ok: false, error: 'Use a code of at least 3 letters or digits.' };
  }

  const kind = input.kind === 'amount' ? 'amount' : 'percent';
  const value = wholeNumber(input.value);
  if (kind === 'percent' && (value < 1 || value > 100)) {
    return { ok: false, error: 'A percent code needs a number from 1 to 100.' };
  }
  if (kind === 'amount' && value < 1) {
    return { ok: false, error: 'A fixed code needs an amount above zero.' };
  }

  const startsAt = dateOrNull(input.startsAt);
  const endsAt = dateOrNull(input.endsAt);
  if (startsAt && endsAt && endsAt.getTime() < startsAt.getTime()) {
    return { ok: false, error: 'The end date must come after the start date.' };
  }

  const values = {
    code,
    label: (input.label ?? '').trim().slice(0, 80),
    kind,
    value,
    minTotalCents: Math.max(0, wholeNumber(input.minTotalCents)),
    startsAt,
    endsAt,
    maxUses: Math.max(0, wholeNumber(input.maxUses)),
    audience: input.audience === 'new_clients' ? 'new_clients' : 'all',
    active: input.active === undefined ? true : Boolean(input.active),
  };

  try {
    if (input.id) {
      const [updated] = await db
        .update(promoCodes)
        .set(values)
        .where(eq(promoCodes.id, input.id))
        .returning();
      if (!updated) return { ok: false, error: 'That code does not exist.' };
      return {
        ok: true,
        promo: { id: updated.id, createdAt: updated.createdAt.toISOString(), ...toRule(updated) },
      };
    }

    const [created] = await db.insert(promoCodes).values(values).returning();
    return {
      ok: true,
      promo: { id: created.id, createdAt: created.createdAt.toISOString(), ...toRule(created) },
    };
  } catch (error) {
    // Drizzle wraps the database error, so the code can sit on the cause.
    const direct = (error as { code?: string }).code;
    const nested = (error as { cause?: { code?: string } }).cause?.code;
    if (direct === '23505' || nested === '23505') {
      return { ok: false, error: `The code ${code} already exists. Pick another one.` };
    }
    throw error;
  }
}

export async function stopPromo(id: number): Promise<boolean> {
  const [row] = await db
    .update(promoCodes)
    .set({ active: false })
    .where(eq(promoCodes.id, id))
    .returning({ id: promoCodes.id });
  return Boolean(row);
}

/**
 * Counts one use of a code. The database check makes two visitors who press
 * Confirm at the same moment safe: only the use that fits the limit wins.
 */
export async function claimPromoUse(id: number, maxUses: number): Promise<boolean> {
  const guard =
    maxUses > 0
      ? and(eq(promoCodes.id, id), lt(promoCodes.uses, maxUses), sql`${promoCodes.active} = true`)
      : and(eq(promoCodes.id, id), sql`${promoCodes.active} = true`);
  const [row] = await db
    .update(promoCodes)
    .set({ uses: sql`${promoCodes.uses} + 1` })
    .where(guard)
    .returning({ id: promoCodes.id });
  return Boolean(row);
}

/**
 * A client is new when no visit of theirs is finished. The rule is simple on
 * purpose: it cannot be argued about at the counter.
 */
export async function isNewClientEmail(email: string): Promise<boolean> {
  const clean = (email ?? '').trim().toLowerCase();
  if (!clean) return true;
  const rows = await db
    .select({ id: bookings.id })
    .from(bookings)
    .innerJoin(clients, eq(bookings.clientId, clients.id))
    .where(
      and(
        eq(clients.email, clean),
        or(eq(bookings.status, 'completed'), eq(bookings.paymentStatus, 'paid')),
      ),
    )
    .limit(1);
  return rows.length === 0;
}
