import { and, eq, gte, lte, ne } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings, clients, siteSettings } from '../../../../src/db/schema.ts';
import {
  buildIcsForBookings,
  isFeedTokenValid,
  type CalendarFeedItem,
  type CalendarFeedSettings,
} from '../../../../src/lib/calendar-feed.ts';
import { getZonedNow } from '../../../../src/lib/booking-logic.ts';
import { clientKey, rateLimit } from '../../../../src/lib/rate-limit.ts';
import type { BookingDogLineItem } from '../../../../src/lib/types.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DAY_MS = 86_400_000;

function shiftDay(dateStr: string, days: number): string {
  return new Date(Date.parse(`${dateStr}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * The studio's private calendar feed. Add the URL to Google Calendar or
 * Outlook once; the app refreshes it. A wrong token gets the same answer as a
 * missing feed, so nobody can probe for one.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const limit = rateLimit(`calendar:${clientKey(req)}`, 30, 60_000);
  if (!limit.ok) {
    return new Response('Too many requests', {
      status: 429,
      headers: { 'Retry-After': String(limit.retryAfterSeconds) },
    });
  }

  try {
    const { token } = await params;
    const provided = (token ?? '').replace(/\.ics$/i, '');

    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    if (!settingsRow) {
      return new Response('Not found', { status: 404 });
    }

    const feed = (settingsRow.calendarSyncConfig ?? {}) as Partial<CalendarFeedSettings>;
    const storedToken = (feed.feedToken ?? '').trim();
    if (!isFeedTokenValid(storedToken, provided)) {
      return new Response('Not found', { status: 404 });
    }

    const today = getZonedNow(settingsRow.timezone ?? 'UTC').date;
    const from = shiftDay(today, -30);
    const to = shiftDay(today, 365);

    const rows = await db
      .select({
        bookingCode: bookings.bookingCode,
        appointmentDate: bookings.appointmentDate,
        appointmentTime: bookings.appointmentTime,
        totalDurationMinutes: bookings.totalDurationMinutes,
        status: bookings.status,
        items: bookings.items,
        notes: bookings.notes,
        clientName: clients.fullName,
      })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(
        and(
          ne(bookings.status, 'cancelled'),
          gte(bookings.appointmentDate, from),
          lte(bookings.appointmentDate, to),
        ),
      );

    const ics = buildIcsForBookings(
      rows.map((row) => {
        const items = (row.items as BookingDogLineItem[] | null) ?? [];
        return {
          bookingCode: row.bookingCode,
          appointmentDate: row.appointmentDate,
          appointmentTime: row.appointmentTime,
          totalDurationMinutes: row.totalDurationMinutes,
          status: row.status,
          notes: row.notes ?? '',
          items: items.map(
            (item): CalendarFeedItem => ({
              dogName: item.dogName,
              serviceName: item.serviceName,
              clientName: row.clientName,
            }),
          ),
        };
      }),
      {
        businessName: settingsRow.businessName,
        address: settingsRow.address,
        timezone: settingsRow.timezone ?? 'UTC',
        includeClientNotes: Boolean(feed.includeClientNotes),
      },
    );

    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="firegroom.ics"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Calendar feed error:', error);
    return new Response('Calendar feed is not available', { status: 500 });
  }
}
