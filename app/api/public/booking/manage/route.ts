import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { bookings, notificationLogs, siteSettings } from '../../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../../src/db/seed.ts';
import { getZonedNow, hoursUntilAppointment } from '../../../../../src/lib/booking-logic.ts';
import { clientKey, rateLimitShared } from '../../../../../src/lib/rate-limit.ts';
import {
  canClientChange,
  dogNamesOf,
  findBookingByToken,
  refundDecision,
  slotIsBookable,
  slotIsTaken,
} from '../../../../../src/lib/booking-manage.ts';
import {
  sendBookingCancelledEmails,
  sendBookingMovedEmails,
} from '../../../../../src/lib/notifications/email.ts';
import { refundBookingPayment } from '../../../../../src/lib/payments/refund.ts';
import { isLateCancel, readNoShowConfig } from '../../../../../src/lib/payments/no-show.ts';
import type { OperatingDay } from '../../../../../src/lib/types.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TOKEN = /^[a-f0-9]{24,64}$/;

function tooMany(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: 'Too many requests. Please wait a few minutes.' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } },
  );
}

/** The visit, the rules and the two buttons the client may press. */
export async function GET(req: Request) {
  const limit = rateLimitShared('manage-view', clientKey(req), 30, 10 * 60_000, 200);
  if (!limit.ok) return tooMany(limit.retryAfterSeconds);

  try {
    await ensureSeeded();
    const token = (new URL(req.url).searchParams.get('token') ?? '').trim();
    if (!TOKEN.test(token)) {
      return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
    }

    const found = await findBookingByToken(token);
    if (!found) {
      return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
    }

    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const windowHours = Number(settingsRow?.cancellationWindowHours ?? 0);
    const now = getZonedNow(settingsRow?.timezone ?? 'UTC');
    const { booking } = found;
    const hoursLeft = hoursUntilAppointment(
      booking.appointmentDate,
      booking.appointmentTime,
      now,
    );
    const permission = canClientChange(booking, windowHours, now);

    return NextResponse.json({
      booking: {
        code: booking.bookingCode,
        date: booking.appointmentDate,
        time: booking.appointmentTime,
        status: booking.status,
        dogs: dogNamesOf(booking.items),
        totalCents: booking.totalCents,
        amountPaidCents: booking.amountPaidCents,
        amountAuthorizedCents: booking.amountAuthorizedCents,
        creditAppliedCents: booking.creditAppliedCents,
        taxCents: booking.taxCents,
        promoCode: booking.promoCode,
        discountCents: booking.discountCents,
        paymentStatus: booking.paymentStatus,
        hoursUntilStart: Math.round(hoursLeft * 10) / 10,
        windowHours,
        canCancel: permission.cancel,
        canReschedule: permission.reschedule,
        policy: permission.reason,
        // The studio's own words about a missed or late-cancelled visit.
        noShowPolicy: readNoShowConfig(settingsRow?.noShowConfig).policyNote,
        lateCancelKeepsDeposit: readNoShowConfig(settingsRow?.noShowConfig).lateCancelKeepsDeposit,
        studioName: settingsRow?.businessName ?? 'The studio',
        studioPhone: settingsRow?.phone ?? '',
      },
    });
  } catch (error) {
    console.error('Manage booking view error:', error);
    return NextResponse.json({ error: 'Could not load this booking.' }, { status: 500 });
  }
}

/** Cancels or moves one visit through the private link. */
export async function POST(req: Request) {
  const limit = rateLimitShared('manage-change', clientKey(req), 8, 10 * 60_000, 80);
  if (!limit.ok) return tooMany(limit.retryAfterSeconds);

  try {
    await ensureSeeded();
    const body = (await req.json().catch(() => ({}))) as {
      token?: string;
      action?: 'cancel' | 'reschedule';
      reason?: string;
      date?: string;
      time?: string;
    };

    const token = (body.token ?? '').trim();
    if (!TOKEN.test(token)) {
      return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
    }
    if (body.action !== 'cancel' && body.action !== 'reschedule') {
      return NextResponse.json({ error: 'Choose cancel or move.' }, { status: 400 });
    }

    const found = await findBookingByToken(token);
    if (!found) {
      return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
    }

    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const { booking, client } = found;
    const windowHours = Number(settingsRow?.cancellationWindowHours ?? 0);
    const now = getZonedNow(settingsRow?.timezone ?? 'UTC');
    const permission = canClientChange(booking, windowHours, now);

    if (body.action === 'cancel' && !permission.cancel) {
      return NextResponse.json({ error: permission.reason }, { status: 400 });
    }
    if (body.action === 'reschedule' && !permission.reschedule) {
      return NextResponse.json({ error: permission.reason }, { status: 400 });
    }

    const dogNames = dogNamesOf(booking.items);
    const studioName = settingsRow?.businessName ?? 'The studio';
    const studioEmail = settingsRow?.email ?? '';

    if (body.action === 'cancel') {
      const hoursLeft = hoursUntilAppointment(
        booking.appointmentDate,
        booking.appointmentTime,
        now,
      );
      const decision = refundDecision({
        paymentStatus: booking.paymentStatus,
        amountPaidCents: booking.amountPaidCents,
        refundedCents: booking.refundedCents,
        hoursUntilStart: hoursLeft,
        windowHours,
      });

      const noShowConfig = readNoShowConfig(settingsRow?.noShowConfig);
      const late = isLateCancel({
        appointmentDate: booking.appointmentDate,
        appointmentTime: booking.appointmentTime,
        cancellationWindowHours: windowHours,
        now,
      });
      // A late cancellation keeps the money only when the studio says so.
      const money =
        late && noShowConfig.enabled && !noShowConfig.lateCancelKeepsDeposit
          ? refundDecision({
              paymentStatus: booking.paymentStatus,
              amountPaidCents: booking.amountPaidCents,
              refundedCents: booking.refundedCents,
              hoursUntilStart: hoursLeft,
              windowHours: 0,
            })
          : decision;

      let moneyNote = money.reason;
      if (
        late &&
        noShowConfig.enabled &&
        noShowConfig.lateCancelKeepsDeposit &&
        !money.refund
      ) {
        moneyNote = `${money.reason} The studio keeps the payment as a late cancellation fee.`;
      }
      if (booking.paymentStatus === 'authorized') {
        // No money was taken, so the hold goes back instead of a refund.
        const released = await refundBookingPayment({ bookingCode: booking.bookingCode });
        moneyNote = released.ok
          ? `${money.reason} The hold on your card is released. No money was taken.`
          : `${money.reason} The studio will release the card hold by hand.`;
      } else if (money.refund && money.amountCents > 0) {
        const refund = await refundBookingPayment({
          bookingCode: booking.bookingCode,
          amountCents: money.amountCents,
        });
        moneyNote = refund.ok
          ? `${money.reason} ${(refund.amountCents / 100).toFixed(2)} ${settingsRow?.currency ?? 'USD'} goes back to your account in a few days.`
          : `${money.reason} The studio will send the refund by hand.`;
      } else if (late && noShowConfig.lateCancelKeepsDeposit) {
        // The studio keeps the deposit. It can refund it by hand if it chooses.
        moneyNote = `${moneyNote} The studio can refund it by hand.`;
      }

      const [updated] = await db
        .update(bookings)
        .set({
          status: 'cancelled',
          cancelledBy: 'client',
          cancelReason: (body.reason ?? '').trim().slice(0, 400),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();

      const sent = await sendBookingCancelledEmails({
        code: booking.bookingCode,
        dogNames,
        date: booking.appointmentDate,
        time: booking.appointmentTime,
        moneyNote,
        clientEmail: client.email,
        studioEmail,
        studioName,
        reason: (body.reason ?? '').trim(),
      });

      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'email',
        type: 'cancellation',
        recipient: client.email,
        subjectOrPreview: `Booking ${booking.bookingCode} cancelled by the client.`,
        status: sent.client.status,
      });

      return NextResponse.json({
        ok: true,
        booking: {
          code: updated.bookingCode,
          status: updated.status,
          date: updated.appointmentDate,
          time: updated.appointmentTime,
        },
        moneyNote,
      });
    }

    // Reschedule.
    const date = (body.date ?? '').trim();
    const time = (body.time ?? '').trim();
    const operatingHours = (settingsRow?.operatingHours ?? []) as OperatingDay[];
    const slot = slotIsBookable({
      date,
      time,
      durationMinutes: booking.totalDurationMinutes,
      operatingHours,
      slotIntervalMinutes: settingsRow?.slotIntervalMinutes ?? 60,
    });
    if (!slot.ok) {
      return NextResponse.json({ error: slot.error }, { status: 400 });
    }

    if (
      await slotIsTaken({
        bookingId: booking.id,
        date,
        time,
        durationMinutes: booking.totalDurationMinutes,
      })
    ) {
      return NextResponse.json(
        { error: 'Another visit already holds that time. Please pick another slot.' },
        { status: 409 },
      );
    }

    const [updated] = await db
      .update(bookings)
      .set({ appointmentDate: date, appointmentTime: time, updatedAt: new Date() })
      .where(eq(bookings.id, booking.id))
      .returning();

    const sent = await sendBookingMovedEmails({
      code: booking.bookingCode,
      dogNames,
      date,
      time,
      previousDate: booking.appointmentDate,
      previousTime: booking.appointmentTime,
      moneyNote: 'Your payment stays with the booking.',
      clientEmail: client.email,
      studioEmail,
      studioName,
    });

    await db.insert(notificationLogs).values({
      bookingId: booking.id,
      channel: 'email',
      type: 'reschedule',
      recipient: client.email,
      subjectOrPreview: `Booking ${booking.bookingCode} moved to ${date} ${time}.`,
      status: sent.client.status,
    });

    return NextResponse.json({
      ok: true,
      booking: {
        code: updated.bookingCode,
        status: updated.status,
        date: updated.appointmentDate,
        time: updated.appointmentTime,
      },
    });
  } catch (error) {
    console.error('Manage booking change error:', error);
    return NextResponse.json(
      { error: 'Could not change this visit. Please call the studio.' },
      { status: 500 },
    );
  }
}
