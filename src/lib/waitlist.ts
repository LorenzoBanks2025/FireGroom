import { and, desc, eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { waitlistEntries } from '../db/schema.ts';

export const WAITLIST_STATUSES = ['waiting', 'offered', 'filled', 'closed'] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export function isWaitlistStatus(value: unknown): value is WaitlistStatus {
  return typeof value === 'string' && (WAITLIST_STATUSES as readonly string[]).includes(value);
}

/** How many clients wait for an earlier slot on one date. */
export async function countWaitingForDate(date: string): Promise<number> {
  const rows = await db
    .select({ id: waitlistEntries.id, preferredDate: waitlistEntries.preferredDate })
    .from(waitlistEntries)
    .where(eq(waitlistEntries.status, 'waiting'));
  if (!date) return rows.length;
  return rows.filter((row) => !row.preferredDate || row.preferredDate === date).length;
}

/** Every entry, newest first. */
export async function listWaitlist(limit = 200) {
  const rows = await db
    .select()
    .from(waitlistEntries)
    .orderBy(desc(waitlistEntries.createdAt))
    .limit(Math.min(Math.max(limit, 1), 500));
  return rows.map((row) => ({
    id: row.id,
    clientName: row.clientName,
    email: row.email,
    phone: row.phone,
    serviceName: row.serviceName,
    preferredDate: row.preferredDate,
    preferredTime: row.preferredTime,
    notes: row.notes,
    status: row.status as WaitlistStatus,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function waitingForId(id: number) {
  const [row] = await db
    .select()
    .from(waitlistEntries)
    .where(eq(waitlistEntries.id, id))
    .limit(1);
  return row ?? null;
}

/** The text the studio sends when a slot may be free. */
export function buildSlotOffer({
  studioName,
  clientName,
  date,
  time,
  link,
}: {
  studioName: string;
  clientName: string;
  date: string;
  time: string;
  link: string;
}): string {
  const studio = studioName || 'the studio';
  const when = date ? (time ? ` on ${date} at ${time}` : ` on ${date}`) : '';
  const name = clientName ? `${clientName}, ` : '';
  return `${name}a slot may be free at ${studio}${when}. Book it here: ${link}`;
}

/** Finds waiting entries that match a freed slot. */
export async function findWaitingMatches(date: string, serviceName = '') {
  const rows = await db
    .select()
    .from(waitlistEntries)
    .where(
      and(
        eq(waitlistEntries.status, 'waiting'),
        or(eq(waitlistEntries.preferredDate, ''), eq(waitlistEntries.preferredDate, date)),
      ),
    )
    .limit(20);
  if (!serviceName) return rows;
  return rows.filter((row) => !row.serviceName || row.serviceName === serviceName);
}
