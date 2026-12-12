import { NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../../../src/db/index.ts';
import {
  bookings,
  clients,
  dogs,
  notificationLogs,
  services,
  siteSettings,
} from '../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import {
  buildCalendarSyncLinks,
  calculateMultiDogBookingTotals,
  computeNextRecurrenceDate,
  fitsBeforeClose,
  getZonedNow,
  hoursUntilAppointment,
  isBookableStart,
  renderTemplateString,
  timesOverlap,
} from '../../../../src/lib/booking-logic.ts';
import { clientKey, rateLimit } from '../../../../src/lib/rate-limit.ts';
import { sendSms } from '../../../../src/lib/notifications/sms.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import { createCheckoutSession, isStripeConfigured } from '../../../../src/lib/payments/stripe.ts';
import type {
  BookingDogLineItem,
  DogSize,
  MessagingConfig,
  OperatingDay,
  PaymentGatewayId,
  RecurrenceCadence,
  ServiceItem,
} from '../../../../src/lib/types.ts';

const RECURRENCE_OPTIONS: RecurrenceCadence[] = [
  'none',
  'weekly',
  'biweekly',
  'every_4_weeks',
  'monthly',
];
const GATEWAY_OPTIONS: PaymentGatewayId[] = [
  'stripe',
  'paypal',
  'venmo',
  'cashapp',
  'authorize_net',
  'ach',
];

export const dynamic = 'force-dynamic';

/** Staff-only notes stay in the studio; clients never receive them. */
function withoutStaffNotes<T extends { groomerNotes?: string | null }>(
  booking: T,
): Omit<T, 'groomerNotes'> {
  const { groomerNotes, ...rest } = booking;
  void groomerNotes;
  return rest;
}

export async function GET(req: Request) {
  const limit = rateLimit(`lookup:${clientKey(req)}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
    const email = (url.searchParams.get('email') ?? '').trim().toLowerCase();

    if (!code || !email) {
      return NextResponse.json(
        { error: 'Booking code and email are required.' },
        { status: 400 },
      );
    }

    const rows = await db
      .select({
        booking: bookings,
        client: clients,
      })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(and(eq(bookings.bookingCode, code), eq(clients.email, email)))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'No appointment found matching that confirmation code and email.' },
        { status: 404 },
      );
    }

    const { booking, client } = rows[0];
    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const items = booking.items as BookingDogLineItem[];
    const dogNames = items.map((d) => d.dogName).join(', ');
    const calendarLinks = buildCalendarSyncLinks({
      title: `${settingsRow?.businessName ?? 'FireGroom'}: ${dogNames}`,
      description: `Booking ${booking.bookingCode} (${items.map((i) => i.serviceName).join(', ')})`,
      location: settingsRow?.address ?? 'FireGroom Studio',
      date: booking.appointmentDate,
      time: booking.appointmentTime,
      durationMinutes: booking.totalDurationMinutes,
    });

    return NextResponse.json({
      booking: {
        ...withoutStaffNotes(booking),
        clientName: client.fullName,
        clientEmail: client.email,
        clientPhone: client.phone,
      },
      calendarLinks,
    });
  } catch (error) {
    console.error('Lookup booking error:', error);
    return NextResponse.json({ error: 'Unable to look up booking.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const limit = rateLimit(`book:${clientKey(req)}`, 6, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many booking attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    await ensureSeeded();
    const body = (await req.json()) as {
      ownerName?: string;
      ownerEmail?: string;
      ownerPhone?: string;
      smsOptIn?: boolean;
      appointmentDate?: string;
      appointmentTime?: string;
      recurrence?: RecurrenceCadence;
      paymentGateway?: PaymentGatewayId;
      notes?: string;
      dogs?: Array<{
        name: string;
        breed: string;
        size: DogSize;
        weightLbs?: number;
        coatType?: string;
        notes?: string;
        serviceId: number;
        addonIds?: number[];
      }>;
    };

    const ownerName = (body.ownerName ?? '').trim();
    const ownerEmail = (body.ownerEmail ?? '').trim().toLowerCase();
    const ownerPhone = (body.ownerPhone ?? '').trim();
    const appointmentDate = (body.appointmentDate ?? '').trim();
    const appointmentTime = (body.appointmentTime ?? '').trim();
    const recurrence: RecurrenceCadence = body.recurrence ?? 'none';
    const paymentGateway: PaymentGatewayId = body.paymentGateway ?? 'stripe';
    const bookingDogs = body.dogs ?? [];

    if (!ownerName || !ownerEmail || !ownerPhone) {
      return NextResponse.json(
        { error: 'Owner name, email, and phone number are required.' },
        { status: 400 },
      );
    }
    if (!appointmentDate || !appointmentTime) {
      return NextResponse.json(
        { error: 'Please select an appointment date and time slot.' },
        { status: 400 },
      );
    }
    if (bookingDogs.length === 0) {
      return NextResponse.json(
        { error: 'Please add at least one dog to your booking.' },
        { status: 400 },
      );
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      !/^\d{2}:\d{2}$/.test(appointmentTime)
    ) {
      return NextResponse.json(
        { error: 'Please provide a valid appointment date and time.' },
        { status: 400 },
      );
    }
    if (!RECURRENCE_OPTIONS.includes(recurrence)) {
      return NextResponse.json({ error: 'Unknown recurring schedule.' }, { status: 400 });
    }
    if (!GATEWAY_OPTIONS.includes(paymentGateway)) {
      return NextResponse.json({ error: 'Unknown payment gateway.' }, { status: 400 });
    }
    for (const d of bookingDogs) {
      if (!d.name?.trim() || !d.breed?.trim() || !d.serviceId) {
        return NextResponse.json(
          { error: 'Every dog must include a name, breed, and grooming package.' },
          { status: 400 },
        );
      }
    }

    const catalogRows = (await db.select().from(services)) as unknown as ServiceItem[];
    let calc: ReturnType<typeof calculateMultiDogBookingTotals>;
    try {
      calc = calculateMultiDogBookingTotals(
        bookingDogs.map((d) => ({
          size: d.size || 'medium',
          serviceId: Number(d.serviceId),
          addonIds: (d.addonIds ?? []).map(Number),
        })),
        catalogRows,
      );
    } catch {
      return NextResponse.json(
        { error: 'One of the selected grooming packages is no longer available.' },
        { status: 400 },
      );
    }

    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const now = getZonedNow(settingsRow?.timezone ?? 'UTC');
    const hoursAhead = hoursUntilAppointment(appointmentDate, appointmentTime, now);
    if (hoursAhead < 0) {
      return NextResponse.json(
        { error: 'That date and time has already passed. Please pick a new slot.' },
        { status: 400 },
      );
    }
    const operatingHours = (settingsRow?.operatingHours ?? []) as OperatingDay[];
    if (
      !isBookableStart(
        appointmentDate,
        appointmentTime,
        operatingHours,
        settingsRow?.slotIntervalMinutes ?? 60,
      )
    ) {
      return NextResponse.json(
        { error: 'The studio is closed at that time. Please pick another slot.' },
        { status: 400 },
      );
    }
    if (!fitsBeforeClose(appointmentDate, appointmentTime, calc.totalDurationMinutes, operatingHours)) {
      return NextResponse.json(
        { error: 'That visit would run past closing time. Please pick an earlier slot.' },
        { status: 400 },
      );
    }

    // The studio can only groom one household at a time.
    const sameDay = await db
      .select({
        appointmentTime: bookings.appointmentTime,
        totalDurationMinutes: bookings.totalDurationMinutes,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.appointmentDate, appointmentDate),
          ne(bookings.status, 'cancelled'),
        ),
      );
    const clashes = sameDay.some((b) =>
      timesOverlap(
        appointmentTime,
        calc.totalDurationMinutes,
        b.appointmentTime,
        b.totalDurationMinutes,
      ),
    );
    if (clashes) {
      return NextResponse.json(
        { error: 'That start time is no longer open. Please pick another slot.' },
        { status: 409 },
      );
    }

    // Upsert client
    const [client] = await db
      .insert(clients)
      .values({
        fullName: ownerName,
        email: ownerEmail,
        phone: ownerPhone,
        smsOptIn: body.smsOptIn ?? true,
      })
      .onConflictDoUpdate({
        target: clients.email,
        set: {
          fullName: ownerName,
          phone: ownerPhone,
          smsOptIn: body.smsOptIn ?? true,
        },
      })
      .returning();

    const byId = new Map(catalogRows.map((s) => [s.id, s]));
    const lineItems: BookingDogLineItem[] = [];

    for (let i = 0; i < bookingDogs.length; i++) {
      const d = bookingDogs[i];
      const [insertedDog] = await db
        .insert(dogs)
        .values({
          clientId: client.id,
          name: d.name.trim(),
          breed: d.breed.trim(),
          size: d.size || 'medium',
          weightLbs: Number(d.weightLbs) || 25,
          coatType: d.coatType?.trim() || 'Double Coat',
          vaccinated: true,
          notes: d.notes?.trim() || '',
        })
        .returning();

      const mainSvc = byId.get(Number(d.serviceId))!;
      const addonIds = (d.addonIds ?? []).map(Number);
      const addons = addonIds
        .map((aid) => byId.get(aid))
        .filter((a): a is ServiceItem => Boolean(a));

      lineItems.push({
        dogId: insertedDog.id,
        dogName: insertedDog.name,
        breed: insertedDog.breed,
        size: d.size || 'medium',
        weightLbs: insertedDog.weightLbs,
        coatType: insertedDog.coatType,
        notes: insertedDog.notes,
        serviceId: mainSvc.id,
        serviceName: mainSvc.name,
        addonIds,
        addonNames: addons.map((a) => a.name),
        durationMinutes:
          mainSvc.durationMinutes +
          addons.reduce((sum, a) => sum + a.durationMinutes, 0),
        subtotalCents: calc.lineSubtotals[i],
      });
    }

    const nextOccurrenceDate = computeNextRecurrenceDate(appointmentDate, recurrence);
    const messaging = settingsRow?.messagingConfig as MessagingConfig | undefined;
    const smsEnabled = Boolean(messaging?.sendSmsOnBookingConfirm && client.smsOptIn);
    const emailEnabled = Boolean(messaging?.sendEmailOnBookingConfirm);

    // Retry when the random code is already taken.
    let bookingCode = '';
    let createdBooking: typeof bookings.$inferSelect | undefined;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      bookingCode = `FG-${crypto.randomInt(2000, 9999)}`;
      try {
        [createdBooking] = await db
          .insert(bookings)
          .values({
        bookingCode,
        clientId: client.id,
        appointmentDate,
        appointmentTime,
        totalDurationMinutes: calc.totalDurationMinutes,
        status: 'confirmed',
        recurrence,
        nextOccurrenceDate,
        paymentGateway,
        paymentStatus: 'pending',
        totalCents: calc.finalTotalCents,
        items: lineItems,
        notes: (body.notes ?? '').trim(),
        groomerNotes: '',
        reminderSent: false,
        smsConfirmationSent: false,
          })
          .returning();
        break;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === '23505' && attempt < 4) continue;
        throw error;
      }
    }
    if (!createdBooking) {
      throw new Error('Could not allocate a booking code.');
    }

    const dogNames = lineItems.map((l) => l.dogName).join(' & ');
    const templateVars = {
      dogs: dogNames,
      date: appointmentDate,
      time: appointmentTime,
      code: bookingCode,
    };

    // Real confirmations. The logged status comes from the provider response.
    let smsSent = false;
    let emailSent = false;

    if (smsEnabled && messaging) {
      const preview = renderTemplateString(messaging.confirmSmsTemplate, templateVars);
      const result = await sendSms({ to: client.phone, body: preview });
      smsSent = result.status === 'sent';
      await db.insert(notificationLogs).values({
        bookingId: createdBooking.id,
        channel: 'sms',
        type: 'booking_confirmation',
        recipient: client.phone,
        subjectOrPreview: preview,
        status: result.status,
      });
    }
    if (emailEnabled && messaging) {
      const subject = renderTemplateString(messaging.confirmEmailSubject, templateVars);
      const text = [
        `Your ${lineItems.map((i) => `${i.dogName} (${i.serviceName})`).join(', ')} appointment is booked.`,
        `Date: ${appointmentDate} at ${appointmentTime}`,
        `Booking code: ${bookingCode}`,
        '',
        `See you soon, ${settingsRow?.businessName ?? 'FireGroom'}`,
      ].join('\n');
      const result = await sendEmail({
        to: client.email,
        subject,
        text,
        fromName: settingsRow?.businessName ?? 'FireGroom',
      });
      emailSent = result.status === 'sent';
      await db.insert(notificationLogs).values({
        bookingId: createdBooking.id,
        channel: 'email',
        type: 'booking_confirmation',
        recipient: client.email,
        subjectOrPreview: subject,
        status: result.status,
      });
    }
    if (smsSent || emailSent) {
      await db
        .update(bookings)
        .set({ smsConfirmationSent: smsSent, emailConfirmationSent: emailSent })
        .where(eq(bookings.id, createdBooking.id));
    }

    // Card payments go to Stripe Checkout. The webhook marks the booking paid.
    let checkoutUrl: string | null = null;
    if (paymentGateway === 'stripe' && (await isStripeConfigured())) {
      const session = await createCheckoutSession({
        bookingId: createdBooking.id,
        bookingCode,
        amountCents: calc.finalTotalCents,
        currency: settingsRow?.currency ?? 'USD',
        description: `${lineItems.map((i) => i.serviceName).join(' + ')} for ${dogNames}`,
        customerEmail: client.email,
        origin: new URL(req.url).origin,
      });
      checkoutUrl = session?.url ?? null;
    }

    const calendarLinks = buildCalendarSyncLinks({
      title: `${settingsRow?.businessName ?? 'FireGroom'}: ${dogNames}`,
      description: `Booking ${createdBooking.bookingCode} — ${lineItems.map((i) => `${i.dogName} (${i.serviceName})`).join(', ')}`,
      location: settingsRow?.address ?? 'FireGroom Studio',
      date: appointmentDate,
      time: appointmentTime,
      durationMinutes: calc.totalDurationMinutes,
    });

    return NextResponse.json(
      {
        booking: {
          ...createdBooking,
          clientName: client.fullName,
          clientEmail: client.email,
          clientPhone: client.phone,
        },
        pricingBreakdown: calc,
        calendarLinks,
        checkoutUrl,
        notificationsDispatched: {
          sms: smsSent,
          email: emailSent,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('Create booking error:', error);
    return NextResponse.json(
      { error: 'Could not complete your booking. Please verify your entries.' },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  const limit = rateLimit(`manage:${clientKey(req)}`, 10, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    await ensureSeeded();
    const body = (await req.json()) as {
      bookingCode?: string;
      email?: string;
      action?: 'reschedule' | 'cancel';
      appointmentDate?: string;
      appointmentTime?: string;
    };

    const code = (body.bookingCode ?? '').trim().toUpperCase();
    const email = (body.email ?? '').trim().toLowerCase();

    if (!code || !email || !body.action) {
      return NextResponse.json(
        { error: 'Booking code, email, and action are required.' },
        { status: 400 },
      );
    }

    const rows = await db
      .select({ booking: bookings, client: clients })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(and(eq(bookings.bookingCode, code), eq(clients.email, email)))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'No booking found matching that code and email.' },
        { status: 404 },
      );
    }

    const { booking, client } = rows[0];

    if (booking.status === 'cancelled') {
      return NextResponse.json(
        { error: 'This booking is already cancelled.' },
        { status: 409 },
      );
    }

    const [changeSettings] = await db.select().from(siteSettings).limit(1);
    const zonedNow = getZonedNow(changeSettings?.timezone ?? 'UTC');
    const windowHours = changeSettings?.cancellationWindowHours ?? 0;
    const hoursLeft = hoursUntilAppointment(
      booking.appointmentDate,
      booking.appointmentTime,
      zonedNow,
    );
    if (hoursLeft < 0) {
      return NextResponse.json(
        { error: 'This appointment has already passed. Please call the studio.' },
        { status: 400 },
      );
    }
    if (hoursLeft < windowHours) {
      return NextResponse.json(
        {
          error: `Online changes close ${windowHours} hours before the appointment. Please call the studio.`,
        },
        { status: 400 },
      );
    }

    if (body.action === 'cancel') {
      const [updated] = await db
        .update(bookings)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(bookings.id, booking.id))
        .returning();

      const cancelMessage = `Booking ${booking.bookingCode} has been cancelled as requested.`;
      const cancelResult = await sendSms({ to: client.phone, body: cancelMessage });
      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'cancellation',
        recipient: client.phone,
        subjectOrPreview: cancelMessage,
        status: cancelResult.status,
      });

      return NextResponse.json({
        booking: {
          ...withoutStaffNotes(updated),
          clientName: client.fullName,
          clientEmail: client.email,
          clientPhone: client.phone,
        },
      });
    }

    if (body.action === 'reschedule') {
      const newDate = (body.appointmentDate ?? '').trim();
      const newTime = (body.appointmentTime ?? '').trim();
      if (!newDate || !newTime) {
        return NextResponse.json(
          { error: 'Please select a new date and time.' },
          { status: 400 },
        );
      }
      if (hoursUntilAppointment(newDate, newTime, zonedNow) < 0) {
        return NextResponse.json(
          { error: 'The new date and time has already passed.' },
          { status: 400 },
        );
      }
      const changeHours = (changeSettings?.operatingHours ?? []) as OperatingDay[];
      if (
        !isBookableStart(
          newDate,
          newTime,
          changeHours,
          changeSettings?.slotIntervalMinutes ?? 60,
        )
      ) {
        return NextResponse.json(
          { error: 'The studio is closed at that time. Please pick another slot.' },
          { status: 400 },
        );
      }
      if (!fitsBeforeClose(newDate, newTime, booking.totalDurationMinutes, changeHours)) {
        return NextResponse.json(
          { error: 'That visit would run past closing time. Please pick an earlier slot.' },
          { status: 400 },
        );
      }

      const sameDay = await db
        .select({
          appointmentTime: bookings.appointmentTime,
          totalDurationMinutes: bookings.totalDurationMinutes,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.appointmentDate, newDate),
            ne(bookings.status, 'cancelled'),
            ne(bookings.id, booking.id),
          ),
        );
      const clash = sameDay.some((b) =>
        timesOverlap(
          newTime,
          booking.totalDurationMinutes,
          b.appointmentTime,
          b.totalDurationMinutes,
        ),
      );
      if (clash) {
        return NextResponse.json(
          { error: 'That start time is no longer open. Please pick another slot.' },
          { status: 409 },
        );
      }

      const nextOccurrenceDate = computeNextRecurrenceDate(
        newDate,
        booking.recurrence as RecurrenceCadence,
      );

      const [updated] = await db
        .update(bookings)
        .set({
          appointmentDate: newDate,
          appointmentTime: newTime,
          nextOccurrenceDate,
          status: 'rescheduled',
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();

      const movedMessage = `Booking ${booking.bookingCode} rescheduled to ${newDate} at ${newTime}.`;
      const movedResult = await sendSms({ to: client.phone, body: movedMessage });
      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'reschedule',
        recipient: client.phone,
        subjectOrPreview: movedMessage,
        status: movedResult.status,
      });

      return NextResponse.json({
        booking: {
          ...withoutStaffNotes(updated),
          clientName: client.fullName,
          clientEmail: client.email,
          clientPhone: client.phone,
        },
      });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (error) {
    console.error('Update booking error:', error);
    return NextResponse.json(
      { error: 'Unable to update booking.' },
      { status: 500 },
    );
  }
}
