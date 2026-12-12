import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { bookings } from '../../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../../src/lib/audit.ts';
import { refundBookingPayment } from '../../../../../src/lib/payments/refund.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Sends money back through the gateway that took it, then records the refund
 * on the booking. The provider decides if the money can move; this route only
 * passes the request on and keeps the studio's record true.
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      id?: number;
      amountCents?: number;
    };
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Booking id required' }, { status: 400 });
    }

    const [booking] = await db
      .select({ bookingCode: bookings.bookingCode })
      .from(bookings)
      .where(eq(bookings.id, id))
      .limit(1);
    if (!booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    const amount = Number(body.amountCents);
    const result = await refundBookingPayment({
      bookingCode: booking.bookingCode,
      amountCents: Number.isFinite(amount) && amount > 0 ? amount : undefined,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error ?? 'Refund failed.' }, { status: 502 });
    }

    const [updated] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, id))
      .limit(1);

    await recordAudit({
      actor: admin.email,
      action: 'booking.refund',
      target: booking.bookingCode,
      detail: {
        amountCents: result.amountCents,
        reference: result.reference ?? '',
        status: result.status ?? '',
      },
    });

    return NextResponse.json({
      refund: { amountCents: result.amountCents, reference: result.reference ?? '' },
      booking: updated,
    });
  } catch (error) {
    console.error('Admin refund error:', error);
    return NextResponse.json({ error: 'The refund did not go through.' }, { status: 500 });
  }
}
