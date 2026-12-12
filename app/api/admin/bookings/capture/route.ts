import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { bookings } from '../../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../../src/lib/audit.ts';
import { captureBookingPayment } from '../../../../../src/lib/payments/capture.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Charges the money the card holds for one booking. The studio presses this
 * when the dog is picked up.
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { id?: number };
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

    const result = await captureBookingPayment(booking.bookingCode);
    if (!result.ok) {
      return NextResponse.json({ error: result.error ?? 'The charge failed.' }, { status: 502 });
    }

    const [updated] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, id))
      .limit(1);

    await recordAudit({
      actor: admin.email,
      action: 'booking.capture',
      target: booking.bookingCode,
      detail: { amountCents: result.amountCents, reference: result.reference ?? '' },
    });

    return NextResponse.json({
      booking: updated,
      capture: { amountCents: result.amountCents, reference: result.reference ?? '' },
    });
  } catch (error) {
    console.error('Admin capture error:', error);
    return NextResponse.json({ error: 'The charge did not go through.' }, { status: 500 });
  }
}
