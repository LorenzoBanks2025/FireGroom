import { and, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bookings, clients, notificationLogs, siteSettings } from '../db/schema.ts';
import { getZonedNow, hoursUntilAppointment, renderTemplateString } from './booking-logic.ts';
import { sendSms } from './notifications/sms.ts';
import type { BookingDogLineItem, MessagingConfig } from './types.ts';

/**
 * Sends the reminder SMS for every visit that is inside the lead window.
 * A later run picks up anything that failed, because reminderSent stays false.
 */
export const MAX_REMINDERS_PER_RUN = 50;
export const DEFAULT_LEAD_HOURS = 24;

export interface ReminderResult {
  scanned: number;
  sent: number;
  skipped: number;
  failed: number;
  dueCodes: string[];
}

/**
 * True when the visit sits inside the reminder window. A visit that already
 * started is not reminded.
 */
export function shouldRemind({
  hoursUntil,
  leadHours,
}: {
  hoursUntil: number;
  leadHours: number;
}): boolean {
  if (!Number.isFinite(hoursUntil) || !Number.isFinite(leadHours)) return false;
  if (leadHours <= 0) return false;
  return hoursUntil >= 0 && hoursUntil <= leadHours;
}

/** The reminder text, or a plain fallback when the template is empty. */
export function buildReminderText({
  template,
  dogs,
  date,
  time,
  code,
}: {
  template?: string | null;
  dogs: string;
  date: string;
  time: string;
  code: string;
}): string {
  const fallback = `Reminder: ${dogs} visits on ${date} at ${time}. Code ${code}.`;
  const clean = (template ?? '').trim();
  if (!clean) return fallback;
  const text = renderTemplateString(clean, { dogs, date, time, code }).trim();
  return text || fallback;
}

/** Moves a YYYY-MM-DD studio date by whole days, without a time zone shift. */
export function addDaysToDateString(date: string, days: number): string {
  const stamp = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(stamp)) return date;
  return new Date(stamp + days * 86400000).toISOString().slice(0, 10);
}

function emptyResult(): ReminderResult {
  return { scanned: 0, sent: 0, skipped: 0, failed: 0, dueCodes: [] };
}

export async function sendDueReminders(
  options: { now?: Date } = {},
): Promise<ReminderResult> {
  const [settings] = await db.select().from(siteSettings).limit(1);
  const messaging = settings?.messagingConfig as MessagingConfig | undefined;
  if (!messaging?.autoReminderEnabled) {
    return emptyResult();
  }

  const leadHours =
    Number(messaging.reminderLeadHours) > 0
      ? Number(messaging.reminderLeadHours)
      : DEFAULT_LEAD_HOURS;
  const studioNow = getZonedNow(
    settings?.timezone ?? 'UTC',
    options.now ?? new Date(),
  );
  const today = studioNow.date;
  const tomorrow = addDaysToDateString(today, 1);

  const rows = await db
    .select({ booking: bookings, client: clients })
    .from(bookings)
    .innerJoin(clients, eq(bookings.clientId, clients.id))
    .where(
      and(
        eq(bookings.reminderSent, false),
        ne(bookings.status, 'cancelled'),
        ne(bookings.status, 'completed'),
        inArray(bookings.appointmentDate, [today, tomorrow]),
      ),
    );

  const due = rows.filter(({ booking }) =>
    shouldRemind({
      hoursUntil: hoursUntilAppointment(
        booking.appointmentDate,
        booking.appointmentTime,
        studioNow,
      ),
      leadHours,
    }),
  );

  const result: ReminderResult = {
    ...emptyResult(),
    scanned: rows.length,
    dueCodes: due.map(({ booking }) => booking.bookingCode),
  };

  for (const { booking, client } of due.slice(0, MAX_REMINDERS_PER_RUN)) {
    const phone = (client.phone ?? '').trim();
    if (!client.smsOptIn || !phone) {
      result.skipped += 1;
      continue;
    }

    try {
      const items = (booking.items ?? []) as BookingDogLineItem[];
      const dogs = items.map((item) => item.dogName).join(' & ') || 'Your dog';
      const text = buildReminderText({
        template: messaging.reminderSmsTemplate,
        dogs,
        date: booking.appointmentDate,
        time: booking.appointmentTime,
        code: booking.bookingCode,
      });

      const sent = await sendSms({ to: phone, body: text });

      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'reminder',
        recipient: phone,
        subjectOrPreview: text,
        status: sent.status,
      });

      if (sent.status === 'sent') {
        await db
          .update(bookings)
          .set({ reminderSent: true, updatedAt: new Date() })
          .where(eq(bookings.id, booking.id));
        result.sent += 1;
      } else {
        // Left unsent on purpose: the next run tries again.
        result.failed += 1;
      }
    } catch (error) {
      console.error(`Reminder failed for booking ${booking.bookingCode}:`, error);
      result.failed += 1;
    }
  }

  return result;
}
