import { NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings, clients, dogs } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import type { BookingDogLineItem } from '../../../../src/lib/types.ts';

export const dynamic = 'force-dynamic';

type CsvValue = string | number | boolean | null | undefined;

/** Money is written as a decimal amount so a spreadsheet can add it up. */
function money(cents: number | null | undefined): string {
  const value = Number(cents ?? 0);
  return (value / 100).toFixed(2);
}

/** One CSV cell. Quotes double inside quotes, and only risky cells get quotes. */
function cell(value: CsvValue): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function toCsv(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers.map(cell).join(',')];
  for (const row of rows) lines.push(row.map(cell).join(','));
  // A trailing newline keeps every spreadsheet reader happy.
  return `${lines.join('\r\n')}\r\n`;
}

function csvResponse(filename: string, body: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const type = new URL(req.url).searchParams.get('type') ?? 'bookings';
  if (type !== 'bookings' && type !== 'payments' && type !== 'clients') {
    return NextResponse.json(
      { error: 'Unknown export type. Use bookings, payments or clients.' },
      { status: 400 },
    );
  }

  try {
    await recordAudit({
      actor: admin.email,
      action: 'data.export',
      target: type,
      detail: { format: 'csv' },
    });

    if (type === 'clients') {
      const [clientRows, dogRows] = await Promise.all([
        db.select().from(clients).orderBy(desc(clients.createdAt)),
        db.select().from(dogs).orderBy(asc(dogs.name)),
      ]);
      const dogsByClient = new Map<number, string[]>();
      for (const dog of dogRows) {
        const list = dogsByClient.get(dog.clientId) ?? [];
        list.push(dog.name);
        dogsByClient.set(dog.clientId, list);
      }
      const body = toCsv(
        [
          'client_id',
          'name',
          'email',
          'phone',
          'sms_opt_in',
          'dogs',
          'notes',
          'created_at',
        ],
        clientRows.map((c) => [
          c.id,
          c.fullName,
          c.email,
          c.phone,
          c.smsOptIn ? 'yes' : 'no',
          (dogsByClient.get(c.id) ?? []).join('; '),
          c.notes,
          new Date(c.createdAt).toISOString(),
        ]),
      );
      return csvResponse(`firegroom-clients-${today()}.csv`, body);
    }

    const rows = await db
      .select({ booking: bookings, client: clients })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .orderBy(desc(bookings.appointmentDate), asc(bookings.appointmentTime));

    if (type === 'payments') {
      const body = toCsv(
        [
          'booking_code',
          'appointment_date',
          'appointment_time',
          'client_name',
          'gateway',
          'payment_status',
          'total',
          'tax',
          'paid',
          'refunded',
          'balance_due',
          'reference',
        ],
        rows.map(({ booking, client }) => {
          const paid = Math.max(0, booking.amountPaidCents - booking.refundedCents);
          return [
            booking.bookingCode,
            booking.appointmentDate,
            booking.appointmentTime,
            client.fullName,
            booking.paymentGateway,
            booking.paymentStatus,
            money(booking.totalCents),
            money(booking.taxCents),
            money(booking.amountPaidCents),
            money(booking.refundedCents),
            money(Math.max(0, booking.totalCents - paid)),
            booking.paymentReference,
          ];
        }),
      );
      return csvResponse(`firegroom-payments-${today()}.csv`, body);
    }

    const body = toCsv(
      [
        'booking_code',
        'appointment_date',
        'appointment_time',
        'status',
        'payment_status',
        'client_name',
        'client_email',
        'client_phone',
        'dogs',
        'services',
        'gateway',
        'total',
        'tax',
        'paid',
        'refunded',
        'cancel_reason',
        'cancelled_by',
      ],
      rows.map(({ booking, client }) => {
        const items = (booking.items ?? []) as BookingDogLineItem[];
        return [
          booking.bookingCode,
          booking.appointmentDate,
          booking.appointmentTime,
          booking.status,
          booking.paymentStatus,
          client.fullName,
          client.email,
          client.phone,
          items.map((item) => item.dogName).join('; '),
          items.map((item) => item.serviceName).join('; '),
          booking.paymentGateway,
          money(booking.totalCents),
          money(booking.taxCents),
          money(booking.amountPaidCents),
          money(booking.refundedCents),
          booking.cancelReason,
          booking.cancelledBy,
        ];
      }),
    );
    return csvResponse(`firegroom-bookings-${today()}.csv`, body);
  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json({ error: 'The export could not be made.' }, { status: 500 });
  }
}
