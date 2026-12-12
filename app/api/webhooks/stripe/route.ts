import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { bookings } from '../../../../src/db/schema.ts';
import { verifyStripeSignature } from '../../../../src/lib/payments/stripe.ts';
import {
  authorizePaymentByCode,
  findBookingCodeByReference,
  markDisputed,
  recordPaymentEvent,
  settlePayment,
} from '../../../../src/lib/payments/shared.ts';
import { getSecret } from '../../../../src/lib/secrets.ts';
import { sendOwnerAlert } from '../../../../src/lib/alerts.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface StripeEvent {
  id?: string;
  type?: string;
  data?: {
    object?: {
      amount_total?: number;
      amount_refunded?: number;
      /** 'unpaid' happens when the studio only holds the money. */
      payment_status?: string;
      payment_intent?: string;
      metadata?: { bookingId?: string; bookingCode?: string; paymentKind?: string };
      payment_intent_data?: { metadata?: { bookingCode?: string } };
      payment_intent_id?: string;
    };
  };
}

/**
 * Stripe events. Each event is handled once, and a refunded booking can never
 * go back to paid when an older event arrives late.
 */
export async function POST(req: Request) {
  const secret = await getSecret('STRIPE_WEBHOOK_SECRET');
  if (!secret) {
    return NextResponse.json({ error: 'Stripe webhook is not configured.' }, { status: 503 });
  }

  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get('stripe-signature'), secret)) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const type = event.type ?? '';
  const object = event.data?.object;
  const metadata = object?.metadata;
  let code = (metadata?.bookingCode ?? '').trim().toUpperCase();

  // Older sessions stored the id only, so look the code up.
  if (!code && metadata?.bookingId) {
    const id = Number(metadata.bookingId);
    if (Number.isFinite(id) && id > 0) {
      const [row] = await db
        .select({ bookingCode: bookings.bookingCode })
        .from(bookings)
        .where(eq(bookings.id, id))
        .limit(1);
      code = row?.bookingCode ?? '';
    }
  }

  const isPaid = type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded';
  const isDispute =
    type.startsWith('charge.dispute.') || type === 'charge.refunded' || type === 'charge.refund.updated';

  if (event.id) {
    const fresh = await recordPaymentEvent({
      provider: 'stripe',
      eventId: event.id,
      type,
      bookingCode: code,
      amountCents: object?.amount_total ?? 0,
    });
    if (!fresh) return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    if (isPaid && code) {
      const reference = object?.payment_intent ?? '';
      const amountCents = Number(object?.amount_total ?? 0);
      if (object?.payment_status === 'unpaid') {
        // A manual capture session only put a hold on the card.
        await authorizePaymentByCode({ code, amountCents, reference });
      } else {
        await settlePayment({ code, amountCents, reference });
      }
    }

    if (isDispute) {
      const reference = object?.payment_intent ?? object?.payment_intent_id ?? '';
      const disputeCode =
        code || (reference ? ((await findBookingCodeByReference(reference)) ?? '') : '');
      if (disputeCode) await markDisputed(disputeCode, reference);
    }
  } catch (error) {
    console.error('Stripe webhook update failed:', error);
    // The owner hears about this now, not when the client calls.
    void sendOwnerAlert({
      key: `stripe-webhook:${code || 'unknown'}`,
      subject: `FireGroom: Stripe payment not saved (${code || 'unknown'})`,
      body: [
        'A Stripe webhook arrived, but the booking was not updated.',
        `Booking: ${code || 'unknown'}`,
        `Event: ${type || 'unknown'}`,
        `Reason: ${error instanceof Error ? error.message : String(error)}`,
        '',
        'Stripe will retry. Check System -> Backups & Error Log if it stays open.',
      ].join('\n'),
    });
    return NextResponse.json({ error: 'Could not save the payment.' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
