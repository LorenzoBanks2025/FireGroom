import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings, clients, notificationLogs, siteSettings } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { renderTemplateString } from '../../../../src/lib/booking-logic.ts';
import type { BookingDogLineItem, MessagingConfig } from '../../../../src/lib/types.ts';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      id?: number;
      status?: string;
      paymentStatus?: string;
      groomerNotes?: string;
      appointmentDate?: string;
      appointmentTime?: string;
      sendReminder?: boolean;
    };

    if (!body.id) {
      return NextResponse.json({ error: 'Booking id required' }, { status: 400 });
    }

    const existingRows = await db
      .select({ booking: bookings, client: clients })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(eq(bookings.id, body.id))
      .limit(1);

    if (existingRows.length === 0) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    const { booking, client } = existingRows[0];

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.status !== undefined) updates.status = body.status;
    if (body.paymentStatus !== undefined) updates.paymentStatus = body.paymentStatus;
    if (body.groomerNotes !== undefined) updates.groomerNotes = body.groomerNotes;
    if (body.appointmentDate !== undefined) updates.appointmentDate = body.appointmentDate;
    if (body.appointmentTime !== undefined) updates.appointmentTime = body.appointmentTime;
    if (body.sendReminder) updates.reminderSent = true;

    const [updated] = await db
      .update(bookings)
      .set(updates)
      .where(eq(bookings.id, booking.id))
      .returning();

    if (body.sendReminder) {
      const [settingsRow] = await db.select().from(siteSettings).limit(1);
      const messaging = settingsRow?.messagingConfig as MessagingConfig | undefined;
      const items = booking.items as BookingDogLineItem[];
      const dogNames = items.map((d) => d.dogName).join(' & ');
      const preview = messaging
        ? renderTemplateString(messaging.reminderSmsTemplate, {
            dogs: dogNames,
            date: updated.appointmentDate,
            time: updated.appointmentTime,
            code: updated.bookingCode,
          })
        : `Reminder for ${dogNames} on ${updated.appointmentDate} at ${updated.appointmentTime}`;

      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'reminder',
        recipient: client.phone,
        subjectOrPreview: preview,
        status: 'sent',
      });
    }

    return NextResponse.json({
      booking: {
        ...updated,
        clientName: client.fullName,
        clientEmail: client.email,
        clientPhone: client.phone,
      },
    });
  } catch (error) {
    console.error('Admin booking update error:', error);
    return NextResponse.json({ error: 'Failed to update booking' }, { status: 500 });
  }
}
