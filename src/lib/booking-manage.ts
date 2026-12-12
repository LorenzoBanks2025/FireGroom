import { and, eq, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bookings, clients } from '../db/schema.ts';
import {
  fitsBeforeClose,
  getZonedNow,
  hoursUntilAppointment,
  isBookableStart,
  timesOverlap,
} from './booking-logic.ts';
import type { BookingDogLineItem, OperatingDay } from './types.ts';

/** What a client may do with one visit, and why not. */
export interface ChangePermission {
  cancel: boolean;
  reschedule: boolean;
  reason: string;
}

/**
 * A client can cancel or move a visit until the studio's change window closes.
 * A closed visit, or one that already started, cannot change online.
 */
export function canClientChange(
  booking: { appointmentDate: string; appointmentTime: string; status: string },
  windowHours: number,
  now: { date: string; minutes: number },
): ChangePermission {
  if (booking.status === 'cancelled') {
    return { cancel: false, reschedule: false, reason: 'This visit is already cancelled.' };
  }
  if (booking.status === 'completed') {
    return { cancel: false, reschedule: false, reason: 'This visit is finished.' };
  }

  const hoursLeft = hoursUntilAppointment(
    booking.appointmentDate,
    booking.appointmentTime,
    now,
  );
  if (hoursLeft < 0) {
    return {
      cancel: false,
      reschedule: false,
      reason: 'This visit has started or passed. Please call the studio.',
    };
  }
  if (hoursLeft < windowHours) {
    return {
      cancel: false,
      reschedule: false,
      reason: `Online changes close ${windowHours} hours before the visit. Please call the studio.`,
    };
  }
  return { cancel: true, reschedule: true, reason: 'You can change this visit online.' };
}

/**
 * The money rule for a client cancellation. Outside the change window the
 * client gets back what the studio still holds. Inside it, the studio decides.
 */
export function refundDecision(params: {
  paymentStatus: string;
  amountPaidCents: number;
  refundedCents?: number;
  hoursUntilStart: number;
  windowHours: number;
}): { refund: boolean; amountCents: number; reason: string } {
  const held = Math.max(0, params.amountPaidCents - (params.refundedCents ?? 0));
  if (held <= 0) {
    return { refund: false, amountCents: 0, reason: 'No money is held for this visit.' };
  }
  if (params.hoursUntilStart < params.windowHours) {
    return {
      refund: false,
      amountCents: 0,
      reason: `A cancellation inside ${params.windowHours} hours keeps the payment. The studio can refund it by hand.`,
    };
  }
  return {
    refund: true,
    amountCents: held,
    reason: 'You cancelled before the change window closed, so the payment is refunded.',
  };
}

export interface ManagedBooking {
  booking: typeof bookings.$inferSelect;
  client: typeof clients.$inferSelect;
}

/** Finds one booking by its private link key. */
export async function findBookingByToken(token: string): Promise<ManagedBooking | null> {
  const clean = token.trim().toLowerCase();
  if (!/^[a-f0-9]{24,64}$/.test(clean)) return null;

  const rows = await db
    .select({ booking: bookings, client: clients })
    .from(bookings)
    .innerJoin(clients, eq(bookings.clientId, clients.id))
    .where(eq(bookings.manageToken, clean))
    .limit(1);

  return rows[0] ?? null;
}

/** True when another live booking already holds the proposed slot. */
export async function slotIsTaken(params: {
  bookingId: number;
  date: string;
  time: string;
  durationMinutes: number;
}): Promise<boolean> {
  const sameDay = await db
    .select({
      appointmentTime: bookings.appointmentTime,
      totalDurationMinutes: bookings.totalDurationMinutes,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.appointmentDate, params.date),
        ne(bookings.status, 'cancelled'),
        ne(bookings.id, params.bookingId),
      ),
    );
  return sameDay.some((row) =>
    timesOverlap(
      params.time,
      params.durationMinutes,
      row.appointmentTime,
      row.totalDurationMinutes,
    ),
  );
}

/** Checks a new slot against the opening hours and the studio grid. */
export function slotIsBookable(params: {
  date: string;
  time: string;
  durationMinutes: number;
  operatingHours: OperatingDay[];
  slotIntervalMinutes: number;
}): { ok: boolean; error?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date) || !/^\d{2}:\d{2}$/.test(params.time)) {
    return { ok: false, error: 'Please pick a date and a time.' };
  }
  if (
    !isBookableStart(params.date, params.time, params.operatingHours, params.slotIntervalMinutes)
  ) {
    return { ok: false, error: 'The studio is closed at that time. Please pick another slot.' };
  }
  if (hoursUntilAppointment(params.date, params.time, getZonedNow('UTC')) < 0) {
    return { ok: false, error: 'That date and time has already passed.' };
  }
  if (
    !fitsBeforeClose(params.date, params.time, params.durationMinutes, params.operatingHours)
  ) {
    return { ok: false, error: 'That visit would run past closing time.' };
  }
  return { ok: true };
}

/** Dog names for an email or the manage page. */
export function dogNamesOf(items: unknown): string {
  const list = Array.isArray(items) ? (items as BookingDogLineItem[]) : [];
  const names = list.map((item) => item.dogName).filter(Boolean);
  return names.length > 0 ? names.join(' & ') : 'your dog';
}
