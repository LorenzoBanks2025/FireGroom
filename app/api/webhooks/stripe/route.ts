import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings } from '../../../../src/db/schema.ts';
import { verifyStripeSignature } from '../../../../src/lib/payments/stripe.ts';
import { getSecret } from '../../../../src/lib/secrets.ts';

export const dynamic = 'force-dynamic';

/** Stripe marks the booking paid only after a signed webhook arrives. */
export async function POST(req: Request) {
  const secret = await getSecret('STRIPE_WEBHOOK_SECRET');
  if (!secret) {
    return NextResponse.json({ error: 'Stripe webhook is not configured.' }, { status: 503 });
  }

  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get('stripe-signature'), secret)) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  let event: { type?: string; data?: { object?: { metadata?: { bookingId?: string } } } };
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const paidEvents = new Set([
    'checkout.session.completed',
    'checkout.session.async_payment_succeeded',
  ]);

  if (event.type && paidEvents.has(event.type)) {
    const bookingId = Number(event.data?.object?.metadata?.bookingId);
    if (Number.isFinite(bookingId) && bookingId > 0) {
      await db
        .update(bookings)
        .set({ paymentStatus: 'paid', updatedAt: new Date() })
        .where(eq(bookings.id, bookingId));
    }
  }

  return NextResponse.json({ received: true });
}
