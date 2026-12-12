import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { busyCalendars, siteSettings } from '../db/schema.ts';
import { parseIcalEvents, type BusyEvent } from './busy-calendar.ts';
import type { BusyCalendar } from './types.ts';

/** How long a read calendar stays fresh before the job reads it again. */
export const BUSY_REFRESH_MINUTES = 15;

/** The studio zone, so a UTC event lands on the right local day. */
async function studioTimezone(): Promise<string> {
  const [row] = await db.select({ timezone: siteSettings.timezone }).from(siteSettings).limit(1);
  return row?.timezone || 'UTC';
}

/** Turns a row into the safe shape the admin screen may see. */
export function toBusyCalendar(row: typeof busyCalendars.$inferSelect): BusyCalendar {
  const events = (row.events ?? []) as BusyEvent[];
  return {
    id: row.id,
    label: row.label,
    active: row.active,
    lastFetchedAt: row.lastFetchedAt ? row.lastFetchedAt.toISOString() : null,
    lastError: row.lastError,
    eventCount: Array.isArray(events) ? events.length : 0,
  };
}

/**
 * Reads one iCal address. A slow or broken feed returns an error and no
 * events; it never throws into the caller.
 */
export async function readFeed(
  url: string,
  timezone?: string,
): Promise<{ events: BusyEvent[]; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const zone = timezone ?? (await studioTimezone());
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        // Google and Outlook both answer a plain GET without a token.
        Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.5',
        'User-Agent': 'FireGroom calendar reader',
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { events: [], error: `The calendar answered ${res.status}.` };
    }
    const text = await res.text();
    if (!/BEGIN:VCALENDAR/i.test(text)) {
      return { events: [], error: 'That address did not return a calendar.' };
    }
    return { events: parseIcalEvents(text, zone), error: '' };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return {
      events: [],
      error: aborted ? 'The calendar took too long to answer.' : 'The calendar could not be read.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Reads one stored calendar again and saves what it found. */
export async function refreshBusyCalendar(id: number): Promise<BusyCalendar | null> {
  const [row] = await db.select().from(busyCalendars).where(eq(busyCalendars.id, id)).limit(1);
  if (!row) return null;

  const { events, error } = await readFeed(row.url);
  const [updated] = await db
    .update(busyCalendars)
    .set({
      // A failed read keeps the last good events, so slots do not open by mistake.
      events: error ? row.events : events,
      lastError: error.slice(0, 300),
      lastFetchedAt: new Date(),
    })
    .where(eq(busyCalendars.id, id))
    .returning();

  return updated ? toBusyCalendar(updated) : null;
}

/** Reads every active calendar whose last read is old enough. */
export async function refreshStaleCalendars(
  maxAgeMinutes = BUSY_REFRESH_MINUTES,
): Promise<{ refreshed: number; failed: number }> {
  const rows = await db
    .select()
    .from(busyCalendars)
    .where(eq(busyCalendars.active, true))
    .orderBy(asc(busyCalendars.id));

  const cutoff = Date.now() - maxAgeMinutes * 60_000;
  let refreshed = 0;
  let failed = 0;

  for (const row of rows) {
    if (row.lastFetchedAt && row.lastFetchedAt.getTime() > cutoff) continue;
    const result = await refreshBusyCalendar(row.id);
    if (result?.lastError) failed += 1;
    else refreshed += 1;
  }

  return { refreshed, failed };
}

/** Every busy window from every active calendar, for the slot filter. */
export async function allBusyEvents(): Promise<BusyEvent[]> {
  const rows = await db
    .select({ events: busyCalendars.events })
    .from(busyCalendars)
    .where(eq(busyCalendars.active, true));

  const events: BusyEvent[] = [];
  for (const row of rows) {
    const list = (row.events ?? []) as BusyEvent[];
    if (Array.isArray(list)) events.push(...list);
  }
  return events;
}

/** Used by the admin route to know whether a feed is already stored. */
export async function findBusyCalendarByUrl(url: string) {
  const [row] = await db
    .select()
    .from(busyCalendars)
    .where(and(eq(busyCalendars.url, url)))
    .limit(1);
  return row ?? null;
}
