import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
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
  renderTemplateString,
} from '../../../../src/lib/booking-logic.ts';
import type {
  BookingDogLineItem,
  DogSize,
  MessagingConfig,
  PaymentGatewayId,
  RecurrenceCadence,
  ServiceItem,
} from '../../../../src/lib/types.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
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
        ...booking,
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
    for (const d of bookingDogs) {
      if (!d.name?.trim() || !d.breed?.trim() || !d.serviceId) {
        return NextResponse.json(
          { error: 'Every dog must include a name, breed, and grooming package.' },
          { status: 400 },
        );
      }
    }

    const catalogRows = (await db.select().from(services)) as unknown as ServiceItem[];
    const calc = calculateMultiDogBookingTotals(
      bookingDogs.map((d) => ({
        size: d.size || 'medium',
        serviceId: Number(d.serviceId),
        addonIds: (d.addonIds ?? []).map(Number),
      })),
      catalogRows,
    );

    const [settingsRow] = await db.select().from(siteSettings).limit(1);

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

    const bookingCode = `FG-${crypto.randomInt(2000, 9999)}`;
    const nextOccurrenceDate = computeNextRecurrenceDate(appointmentDate, recurrence);
    const messaging = settingsRow?.messagingConfig as MessagingConfig | undefined;
    const smsEnabled = Boolean(messaging?.sendSmsOnBookingConfirm && client.smsOptIn);
    const emailEnabled = Boolean(messaging?.sendEmailOnBookingConfirm);

    const [createdBooking] = await db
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
        paymentStatus: 'paid',
        totalCents: calc.finalTotalCents,
        items: lineItems,
        notes: (body.notes ?? '').trim(),
        groomerNotes: '',
        reminderSent: false,
        smsConfirmationSent: smsEnabled,
      })
      .returning();

    const dogNames = lineItems.map((l) => l.dogName).join(' & ');
    if (smsEnabled && messaging) {
      await db.insert(notificationLogs).values({
        bookingId: createdBooking.id,
        channel: 'sms',
        type: 'booking_confirmation',
        recipient: client.phone,
        subjectOrPreview: renderTemplateString(messaging.confirmSmsTemplate, {
          dogs: dogNames,
          date: appointmentDate,
          time: appointmentTime,
          code: bookingCode,
        }),
        status: 'sent',
      });
    }
    if (emailEnabled && messaging) {
      await db.insert(notificationLogs).values({
        bookingId: createdBooking.id,
        channel: 'email',
        type: 'booking_confirmation',
        recipient: client.email,
        subjectOrPreview: renderTemplateString(messaging.confirmEmailSubject, {
          dogs: dogNames,
          date: appointmentDate,
          time: appointmentTime,
          code: bookingCode,
        }),
        status: 'sent',
      });
    }

    const calendarLinks = buildCalendarSyncLinks({
      title: `${settingsRow?.businessName ?? 'FireGroom'}: ${dogNames}`,
      description: `Booking ${bookingCode} — ${lineItems.map((i) => `${i.dogName} (${i.serviceName})`).join(', ')}`,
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
        notificationsDispatched: {
          sms: smsEnabled,
          email: emailEnabled,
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

    if (body.action === 'cancel') {
      const [updated] = await db
        .update(bookings)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(bookings.id, booking.id))
        .returning();

      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'cancellation',
        recipient: client.phone,
        subjectOrPreview: `Booking ${booking.bookingCode} has been cancelled as requested.`,
        status: 'sent',
      });

      return NextResponse.json({
        booking: {
          ...updated,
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

      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'reschedule',
        recipient: client.phone,
        subjectOrPreview: `Booking ${booking.bookingCode} rescheduled to ${newDate} at ${newTime}.`,
        status: 'sent',
      });

      return NextResponse.json({
        booking: {
          ...updated,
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
