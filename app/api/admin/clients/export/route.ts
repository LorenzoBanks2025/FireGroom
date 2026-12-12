import { NextResponse } from 'next/server';
import { eq, inArray } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  bookings,
  clientLoginTokens,
  clientSessions,
  clients,
  creditEntries,
  creditPurchases,
  dogs,
  notificationLogs,
  reviews,
} from '../../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../../src/lib/audit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The client data tools that privacy law asks for.
 * GET gives one person every record the studio holds, as JSON or CSV.
 * POST erases that person, and refuses when money is still open.
 */

/** Everything the studio holds about one client. */
async function collectClientData(clientId: number) {
  const [client] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!client) return null;

  const [dogRows, bookingRows, reviewRows, creditRows] = await Promise.all([
    db.select().from(dogs).where(eq(dogs.clientId, clientId)),
    db.select().from(bookings).where(eq(bookings.clientId, clientId)),
    db.select().from(reviews).where(eq(reviews.clientId, clientId)),
    db.select().from(creditPurchases).where(eq(creditPurchases.clientId, clientId)),
  ]);

  const bookingIds = bookingRows.map((row) => row.id);
  const creditIds = creditRows.map((row) => row.id);

  type LogRow = typeof notificationLogs.$inferSelect;
  type EntryRow = typeof creditEntries.$inferSelect;
  let logRows: LogRow[] = [];
  let entryRows: EntryRow[] = [];
  if (bookingIds.length) {
    logRows = await db
      .select()
      .from(notificationLogs)
      .where(inArray(notificationLogs.bookingId, bookingIds));
  }
  if (creditIds.length) {
    entryRows = await db
      .select()
      .from(creditEntries)
      .where(inArray(creditEntries.creditId, creditIds));
  }

  return {
    exportedAt: new Date().toISOString(),
    client,
    dogs: dogRows,
    bookings: bookingRows,
    notifications: logRows,
    reviews: reviewRows,
    credits: creditRows,
    creditEntries: entryRows,
  };
}

type ClientData = NonNullable<Awaited<ReturnType<typeof collectClientData>>>;

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** One flat table: every record on its own line. */
function toCsv(data: ClientData): string {
  const rows: string[][] = [
    ['record', 'id', 'name', 'email', 'phone', 'date', 'time', 'status', 'amount_cents', 'detail'],
  ];
  const c = data.client;
  rows.push(['client', String(c.id), c.fullName, c.email, c.phone, '', '', '', '', c.notes]);
  for (const dog of data.dogs) {
    rows.push([
      'dog',
      String(dog.id),
      dog.name,
      '',
      '',
      '',
      '',
      dog.vaccinated ? 'vaccinated' : 'no vaccination on file',
      '',
      `${dog.breed}, ${dog.size}, ${dog.weightLbs} lb, ${dog.coatType}. ${dog.notes}`,
    ]);
  }
  for (const b of data.bookings) {
    rows.push([
      'booking',
      String(b.id),
      b.bookingCode,
      '',
      '',
      b.appointmentDate,
      b.appointmentTime,
      `${b.status}/${b.paymentStatus}`,
      String(b.totalCents),
      `paid ${b.amountPaidCents}, refunded ${b.refundedCents}, tax ${b.taxCents}, notes: ${b.notes}`,
    ]);
  }
  for (const n of data.notifications) {
    rows.push([
      'notification',
      String(n.id),
      n.type,
      n.recipient,
      '',
      '',
      '',
      n.status,
      '',
      n.subjectOrPreview,
    ]);
  }
  for (const r of data.reviews) {
    rows.push([
      'review',
      String(r.id),
      r.authorName,
      '',
      '',
      '',
      '',
      r.published ? 'published' : 'held',
      '',
      `${r.rating} stars: ${r.body}`,
    ]);
  }
  for (const credit of data.credits) {
    rows.push([
      'credit',
      String(credit.id),
      credit.label || credit.kind,
      credit.recipientEmail || credit.buyerEmail,
      '',
      '',
      '',
      credit.paymentStatus,
      String(credit.balanceCents),
      `code ${credit.code}, bought ${credit.amountCents}`,
    ]);
  }
  for (const entry of data.creditEntries) {
    rows.push([
      'credit_entry',
      String(entry.id),
      entry.reason,
      '',
      '',
      '',
      '',
      entry.bookingCode,
      String(entry.deltaCents),
      entry.actor,
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Why the studio must not erase this client yet, or an empty string. */
function eraseBlocker(rows: ClientData['bookings']): string {
  const today = new Date().toISOString().slice(0, 10);
  const hold = rows.find(
    (b) => b.amountAuthorizedCents > 0 && b.status !== 'cancelled' && b.paymentStatus === 'authorized',
  );
  if (hold) {
    return `Booking ${hold.bookingCode} holds ${(hold.amountAuthorizedCents / 100).toFixed(2)} on a card. Charge or release it first.`;
  }
  const owed = rows.find((b) => {
    const open = b.totalCents - b.amountPaidCents - b.creditAppliedCents;
    return (
      open > 0 &&
      b.status !== 'cancelled' &&
      b.appointmentDate < today &&
      b.paymentStatus !== 'refunded'
    );
  });
  if (owed) {
    return `Booking ${owed.bookingCode} from ${owed.appointmentDate} still owes money. Take the payment or mark it paid first.`;
  }
  return '';
}

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const clientId = Number(url.searchParams.get('clientId') ?? 0);
  const format = (url.searchParams.get('format') ?? 'json').toLowerCase();

  if (!Number.isFinite(clientId) || clientId <= 0) {
    return NextResponse.json({ error: 'A clientId is required.' }, { status: 400 });
  }

  try {
    const data = await collectClientData(Math.trunc(clientId));
    if (!data) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    await recordAudit({
      actor: admin.email,
      action: 'client.export',
      target: String(clientId),
      detail: { format, bookings: data.bookings.length, dogs: data.dogs.length },
    });

    if (format === 'csv') {
      return new NextResponse(toCsv(data), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="firegroom-client-${clientId}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="firegroom-client-${clientId}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Client export failed:', error);
    return NextResponse.json({ error: 'Could not build the client export.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      clientId?: number;
      erase?: boolean;
      confirmName?: string;
    };
    const clientId = Number(body.clientId ?? 0);
    if (!body.erase || !Number.isFinite(clientId) || clientId <= 0) {
      return NextResponse.json(
        { error: 'Send clientId and erase: true to remove a client.' },
        { status: 400 },
      );
    }

    const data = await collectClientData(Math.trunc(clientId));
    if (!data) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    // The admin must type the full name. A stray click never erases a record.
    if ((body.confirmName ?? '').trim().toLowerCase() !== data.client.fullName.trim().toLowerCase()) {
      return NextResponse.json(
        { error: 'Type the client name exactly to confirm the erase.' },
        { status: 400 },
      );
    }

    const blocked = eraseBlocker(data.bookings);
    if (blocked) {
      return NextResponse.json({ error: blocked }, { status: 409 });
    }

    const bookingIds = data.bookings.map((row) => row.id);
    const creditIds = data.credits.map((row) => row.id);

    const counts = await db.transaction(async (tx) => {
      if (creditIds.length) {
        await tx.delete(creditEntries).where(inArray(creditEntries.creditId, creditIds));
      }
      await tx.delete(creditPurchases).where(eq(creditPurchases.clientId, clientId));
      await tx.delete(reviews).where(eq(reviews.clientId, clientId));
      if (bookingIds.length) {
        await tx.delete(notificationLogs).where(inArray(notificationLogs.bookingId, bookingIds));
      }
      await tx.delete(clientSessions).where(eq(clientSessions.clientId, clientId));
      await tx.delete(clientLoginTokens).where(eq(clientLoginTokens.clientId, clientId));
      await tx.delete(bookings).where(eq(bookings.clientId, clientId));
      const deletedDogs = await tx.delete(dogs).where(eq(dogs.clientId, clientId)).returning({ id: dogs.id });
      await tx.delete(clients).where(eq(clients.id, clientId));
      return {
        dogs: deletedDogs.length,
        bookings: bookingIds.length,
        notifications: data.notifications.length,
        reviews: data.reviews.length,
        credits: creditIds.length,
      };
    });

    await recordAudit({
      actor: admin.email,
      action: 'client.erase',
      target: String(clientId),
      detail: { name: data.client.fullName, ...counts },
    });

    return NextResponse.json({ erased: true, counts });
  } catch (error) {
    console.error('Client erase failed:', error);
    return NextResponse.json({ error: 'Could not erase this client.' }, { status: 500 });
  }
}
