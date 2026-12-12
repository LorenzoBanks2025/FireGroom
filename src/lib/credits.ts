import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bookings, clients, creditEntries, creditPurchases, siteSettings } from '../db/schema.ts';
import type { CreditPurchase, CreditsConfig } from './types.ts';
import { canMovePayment } from './payments/shared.ts';
import {
  creditIsUsable,
  expiryDate,
  newCreditCode,
  normalizeCreditsConfig,
  refundCredit,
  spendCredit,
} from './credits-rules.ts';

/**
 * Prepaid packs, gift cards and studio credit.
 *
 * A credit is a pot of money the studio already holds. A booking spends from
 * that pot before the client owes anything. Every move writes a row to
 * credit_entries, so a balance can always be explained.
 */

export {
  DEFAULT_CREDITS_CONFIG,
  creditIsUsable,
  expiryDate,
  newCreditCode,
  normalizeCreditsConfig,
  refundCredit,
  spendCredit,
} from './credits-rules.ts';

/** The settings row, with every credit key filled in. */
export async function creditsConfig(): Promise<CreditsConfig> {
  const [row] = await db
    .select({ creditsConfig: siteSettings.creditsConfig })
    .from(siteSettings)
    .limit(1);
  return normalizeCreditsConfig(row?.creditsConfig);
}

function toCredit(row: typeof creditPurchases.$inferSelect): CreditPurchase {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind as CreditPurchase['kind'],
    label: row.label,
    clientId: row.clientId,
    buyerName: row.buyerName,
    buyerEmail: row.buyerEmail,
    recipientName: row.recipientName,
    recipientEmail: row.recipientEmail,
    message: row.message,
    amountCents: row.amountCents,
    balanceCents: row.balanceCents,
    sessionsTotal: row.sessionsTotal,
    sessionsUsed: row.sessionsUsed,
    paymentGateway: row.paymentGateway,
    paymentStatus: row.paymentStatus,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The most recent credits, newest first, with the client name when known. */
export async function listCredits(
  limit = 200,
): Promise<Array<CreditPurchase & { clientName: string }>> {
  const rows = await db
    .select({ credit: creditPurchases, clientName: clients.fullName })
    .from(creditPurchases)
    .leftJoin(clients, eq(creditPurchases.clientId, clients.id))
    .orderBy(desc(creditPurchases.createdAt))
    .limit(Math.min(Math.max(limit, 1), 500));
  return rows.map((row) => ({ ...toCredit(row.credit), clientName: row.clientName ?? '' }));
}

export async function findCreditByCode(code: string) {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  const [row] = await db
    .select()
    .from(creditPurchases)
    .where(eq(creditPurchases.code, clean))
    .limit(1);
  return row ?? null;
}

export interface CreateCreditInput {
  kind: 'pack' | 'gift_card' | 'credit';
  label?: string;
  amountCents: number;
  sessionsTotal?: number;
  clientId?: number | null;
  buyerName?: string;
  buyerEmail?: string;
  recipientName?: string;
  recipientEmail?: string;
  message?: string;
  actor: string;
}

/**
 * Records a credit the studio sold or gave away. The money comes in by other
 * means (cash, card at the studio or a payment link), so no gateway is called.
 */
export async function createCredit(input: CreateCreditInput): Promise<CreditPurchase> {
  const config = await creditsConfig();
  const amount = Math.max(0, Math.round(input.amountCents));
  const sessions = Math.max(0, Math.round(input.sessionsTotal ?? 0));
  const kind = input.kind;
  const label =
    input.label?.trim() ||
    (kind === 'gift_card' ? 'Gift card' : kind === 'pack' ? `${sessions} visit pack` : 'Studio credit');

  // A code collision is very unlikely, but a second try is cheap.
  let code = newCreditCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const taken = await findCreditByCode(code);
    if (!taken) break;
    code = newCreditCode();
  }

  const [row] = await db
    .insert(creditPurchases)
    .values({
      code,
      kind,
      label,
      clientId: input.clientId ?? null,
      buyerName: input.buyerName?.trim() ?? '',
      buyerEmail: input.buyerEmail?.trim() ?? '',
      recipientName: input.recipientName?.trim() ?? '',
      recipientEmail: input.recipientEmail?.trim() ?? '',
      message: input.message?.trim() ?? '',
      amountCents: amount,
      balanceCents: amount,
      sessionsTotal: sessions,
      sessionsUsed: 0,
      paymentGateway: 'studio',
      paymentStatus: 'paid',
      expiresAt: expiryDate(config.expiryMonths),
    })
    .returning();

  await db.insert(creditEntries).values({
    creditId: row.id,
    deltaCents: amount,
    reason: `Credit created (${kind})`,
    actor: input.actor.slice(0, 200),
  });

  return toCredit(row);
}

export interface ApplyCreditResult {
  ok: boolean;
  error?: string;
  appliedCents?: number;
  balanceCents?: number;
  booking?: {
    bookingCode: string;
    totalCents: number;
    amountPaidCents: number;
    creditAppliedCents: number;
    paymentStatus: string;
  };
}

/**
 * Spends credit on one visit. It never takes more than the visit still owes,
 * and it marks the visit paid when credit covers the whole total.
 */
export async function applyCreditToBooking(params: {
  creditCode: string;
  bookingCode: string;
  actor: string;
}): Promise<ApplyCreditResult> {
  const credit = await findCreditByCode(params.creditCode);
  if (!credit) return { ok: false, error: 'That code is not a credit.' };
  if (credit.paymentStatus !== 'paid') {
    return { ok: false, error: 'This credit was not paid for yet.' };
  }
  if (!creditIsUsable(credit)) {
    return { ok: false, error: 'This credit has expired or has no money left.' };
  }

  const [booking] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.bookingCode, params.bookingCode.trim().toUpperCase()))
    .limit(1);
  if (!booking) return { ok: false, error: 'Booking not found.' };
  if (booking.status === 'cancelled') {
    return { ok: false, error: 'That visit is cancelled.' };
  }

  const owed =
    booking.totalCents -
    booking.amountPaidCents -
    booking.amountAuthorizedCents -
    booking.creditAppliedCents;
  if (owed <= 0) {
    return { ok: false, error: 'That visit is already covered.' };
  }

  const spend = spendCredit({ balanceCents: credit.balanceCents, amountCents: owed });
  if (spend.appliedCents <= 0) {
    return { ok: false, error: 'That credit has no money left.' };
  }

  const nextCreditApplied = booking.creditAppliedCents + spend.appliedCents;
  const covered =
    booking.amountPaidCents + nextCreditApplied + booking.amountAuthorizedCents >=
    booking.totalCents;
  const nextStatus =
    covered && canMovePayment(booking.paymentStatus, 'paid') ? 'paid' : booking.paymentStatus;

  await db
    .update(creditPurchases)
    .set({
      balanceCents: spend.newBalanceCents,
      sessionsUsed:
        credit.sessionsTotal > 0 && booking.creditAppliedCents === 0
          ? Math.min(credit.sessionsTotal, credit.sessionsUsed + 1)
          : credit.sessionsUsed,
    })
    .where(eq(creditPurchases.id, credit.id));

  await db.insert(creditEntries).values({
    creditId: credit.id,
    bookingCode: booking.bookingCode,
    deltaCents: -spend.appliedCents,
    reason: `Spent on booking ${booking.bookingCode}`,
    actor: params.actor.slice(0, 200),
  });

  await db
    .update(bookings)
    .set({
      creditAppliedCents: nextCreditApplied,
      paymentStatus: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  return {
    ok: true,
    appliedCents: spend.appliedCents,
    balanceCents: spend.newBalanceCents,
    booking: {
      bookingCode: booking.bookingCode,
      totalCents: booking.totalCents,
      amountPaidCents: booking.amountPaidCents,
      creditAppliedCents: nextCreditApplied,
      paymentStatus: nextStatus,
    },
  };
}

/**
 * Puts credit back on the pot for a visit. Used when the studio cancels a
 * visit that was paid with credit.
 */
export async function returnCreditForBooking(params: {
  bookingCode: string;
  actor: string;
}): Promise<{ ok: boolean; returnedCents: number }> {
  const [booking] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.bookingCode, params.bookingCode.trim().toUpperCase()))
    .limit(1);
  if (!booking || booking.creditAppliedCents <= 0) return { ok: false, returnedCents: 0 };

  const [entry] = await db
    .select({ creditId: creditEntries.creditId })
    .from(creditEntries)
    .where(
      and(
        eq(creditEntries.bookingCode, booking.bookingCode),
        eq(creditEntries.deltaCents, -booking.creditAppliedCents),
      ),
    )
    .limit(1);
  if (!entry) return { ok: false, returnedCents: 0 };

  const [credit] = await db
    .select()
    .from(creditPurchases)
    .where(eq(creditPurchases.id, entry.creditId))
    .limit(1);
  if (!credit) return { ok: false, returnedCents: 0 };

  const back = refundCredit({
    balanceCents: credit.balanceCents,
    amountCents: booking.creditAppliedCents,
    maxCents: credit.amountCents,
  });
  if (back.appliedCents <= 0) return { ok: false, returnedCents: 0 };

  await db
    .update(creditPurchases)
    .set({ balanceCents: back.newBalanceCents })
    .where(eq(creditPurchases.id, credit.id));
  await db.insert(creditEntries).values({
    creditId: credit.id,
    bookingCode: booking.bookingCode,
    deltaCents: back.appliedCents,
    reason: `Returned from booking ${booking.bookingCode}`,
    actor: params.actor.slice(0, 200),
  });
  await db
    .update(bookings)
    .set({ creditAppliedCents: 0, updatedAt: new Date() })
    .where(eq(bookings.id, booking.id));

  return { ok: true, returnedCents: back.appliedCents };
}

/** Stops a credit. The balance goes to zero and the reason is recorded. */
export async function voidCredit(params: {
  id: number;
  actor: string;
  reason?: string;
}): Promise<boolean> {
  const [credit] = await db
    .select()
    .from(creditPurchases)
    .where(eq(creditPurchases.id, params.id))
    .limit(1);
  if (!credit || credit.balanceCents <= 0) return false;
  const lost = credit.balanceCents;

  await db
    .update(creditPurchases)
    .set({ balanceCents: 0, paymentStatus: 'void' })
    .where(eq(creditPurchases.id, credit.id));
  await db.insert(creditEntries).values({
    creditId: credit.id,
    deltaCents: -lost,
    reason: params.reason?.trim() || 'Credit voided',
    actor: params.actor.slice(0, 200),
  });
  return true;
}

/** Zeroes the credits whose date has passed. Safe to run many times. */
export async function expireDueCredits(now: Date = new Date()): Promise<number> {
  const rows = await db
    .select({
      id: creditPurchases.id,
      balanceCents: creditPurchases.balanceCents,
      expiresAt: creditPurchases.expiresAt,
    })
    .from(creditPurchases)
    .where(eq(creditPurchases.paymentStatus, 'paid'));

  let expired = 0;
  for (const row of rows) {
    if (!creditIsUsable({ balanceCents: row.balanceCents, expiresAt: row.expiresAt }, now)) continue;
    await db
      .update(creditPurchases)
      .set({ balanceCents: 0, paymentStatus: 'expired' })
      .where(eq(creditPurchases.id, row.id));
    await db.insert(creditEntries).values({
      creditId: row.id,
      deltaCents: -row.balanceCents,
      reason: 'Credit expired',
      actor: 'system',
    });
    expired += 1;
  }
  return expired;
}

/** Every move on one credit, newest first. */
export async function creditHistory(creditId: number) {
  return db
    .select()
    .from(creditEntries)
    .where(eq(creditEntries.creditId, creditId))
    .orderBy(desc(creditEntries.createdAt))
    .limit(50);
}
