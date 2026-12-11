import { NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings } from '../../../../src/db/schema.ts';
import {
  generateAvailableTimeSlots,
  getZonedNow,
} from '../../../../src/lib/booking-logic.ts';
import { getPublicSiteBundle } from '../../../../src/lib/public-data.ts';
import type { OperatingDay } from '../../../../src/lib/types.ts';
import { clientKey, rateLimit } from '../../../../src/lib/rate-limit.ts';

export const dynamic = 'force-dynamic';

/**
 * Returns only the time slots for one date.
 * The old bootstrap route reloaded the whole site on every date change.
 */
export async function GET(req: Request) {
  const limit = rateLimit(`slots:${clientKey(req)}`, 90, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    const url = new URL(req.url);
    const dateParam = url.searchParams.get('date');
    if (!dateParam) {
      return NextResponse.json({ availableSlots: [] });
    }

    const { settings } = await getPublicSiteBundle();

    const existingBookings = await db
      .select({
        appointmentTime: bookings.appointmentTime,
        totalDurationMinutes: bookings.totalDurationMinutes,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.appointmentDate, dateParam),
          ne(bookings.status, 'cancelled'),
        ),
      );

    const now = getZonedNow(settings.timezone);

    const availableSlots = generateAvailableTimeSlots(
      dateParam,
      settings.operatingHours as OperatingDay[],
      settings.slotIntervalMinutes,
      [],
      {
        bookedRanges: existingBookings.map((b) => ({
          time: b.appointmentTime,
          durationMinutes: b.totalDurationMinutes,
        })),
        blockedBeforeMinutes: dateParam === now.date ? now.minutes : undefined,
      },
    );

    return NextResponse.json(
      { availableSlots },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('Slots API error:', error);
    return NextResponse.json({ error: 'Failed to load time slots.' }, { status: 500 });
  }
}
