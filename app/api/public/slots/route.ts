import { NextResponse } from 'next/server';
import { and, asc, eq, ne } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings, staff, timeOffBlocks } from '../../../../src/db/schema.ts';
import {
  generateAvailableTimeSlots,
  getZonedNow,
} from '../../../../src/lib/booking-logic.ts';
import { getPublicSiteBundle } from '../../../../src/lib/public-data.ts';
import type { OperatingDay } from '../../../../src/lib/types.ts';
import { clientKey, rateLimit } from '../../../../src/lib/rate-limit.ts';
import { countWaitingForDate } from '../../../../src/lib/waitlist.ts';
import { staffForSlot, studioIsShut } from '../../../../src/lib/staff.ts';
import { slotClashesBusy } from '../../../../src/lib/busy-calendar.ts';
import { allBusyEvents } from '../../../../src/lib/busy-calendar-sync.ts';
import type { StaffMember } from '../../../../src/lib/types.ts';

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

    // Time the studio or one groomer is shut: lunch, a vet run, a holiday.
    // The owner's own calendar counts as shut time too.
    const [dayBlocks, activeStaffRows, busyEvents] = await Promise.all([
      db.select().from(timeOffBlocks).where(eq(timeOffBlocks.date, dateParam)),
      db.select().from(staff).where(eq(staff.active, true)).orderBy(asc(staff.name)),
      allBusyEvents(),
    ]);
    const activeStaff = activeStaffRows as unknown as StaffMember[];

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

    // Drop the slots that run into a closed window. When every groomer is
    // busy or away the slot goes too, because nobody can take the dog.
    const openSlots = availableSlots
      .filter(
        (slot) =>
          !studioIsShut({
            date: dateParam,
            time: slot.time,
            durationMinutes: settings.slotIntervalMinutes,
            blocks: dayBlocks,
            activeStaff,
          }) &&
          // A visit that runs into the owner's own calendar stays closed.
          !slotClashesBusy({
            date: dateParam,
            time: slot.time,
            durationMinutes: settings.slotIntervalMinutes,
            events: busyEvents,
          }),
      )
      .map((slot) => {
        if (activeStaff.length === 0) return slot;
        const member = staffForSlot({
          date: dateParam,
          time: slot.time,
          durationMinutes: settings.slotIntervalMinutes,
          blocks: dayBlocks,
          activeStaff,
        });
        return member ? { ...slot, staffId: member.id } : slot;
      });

    // A full day is the moment to offer the waiting list. The count is only
    // added when the day is full, so the booking form keeps its old shape.
    if (openSlots.length === 0) {
      const waitlistCount = await countWaitingForDate(dateParam);
      return NextResponse.json(
        { availableSlots: openSlots, waitlistCount },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { availableSlots: openSlots },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('Slots API error:', error);
    return NextResponse.json({ error: 'Failed to load time slots.' }, { status: 500 });
  }
}
