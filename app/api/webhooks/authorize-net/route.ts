import { NextResponse } from 'next/server';
import {
  parseAuthorizeNetEvent,
  verifyWebhookSignature,
} from '../../../../src/lib/payments/authorize-net.ts';
import {
  authorizePaymentByCode,
  recordPaymentEvent,
  settlePayment,
} from '../../../../src/lib/payments/shared.ts';
import { getSecret } from '../../../../src/lib/secrets.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Authorize.net calls this after a payment is approved. The body is checked
 * against the signature key first, so a stranger cannot mark a booking paid.
 */
export async function POST(req: Request) {
  const signatureKey = await getSecret('AUTHORIZE_NET_SIGNATURE_KEY');
  if (!signatureKey) {
    return NextResponse.json(
      { error: 'Authorize.net webhook is not configured.' },
      { status: 503 },
    );
  }

  const rawBody = await req.text();
  if (!verifyWebhookSignature(rawBody, req.headers.get('x-anet-signature'), signatureKey)) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  const payment = parseAuthorizeNetEvent(rawBody);
  if (!payment) {
    return NextResponse.json({ received: true });
  }

  const fresh = await recordPaymentEvent({
    provider: 'authorize_net',
    eventId: payment.eventId,
    type: payment.type,
    bookingCode: payment.code ?? '',
    amountCents: payment.amountCents,
  });
  if (!fresh) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  if (payment.code) {
    // An auth-only charge holds the money. The studio charges it at pickup.
    const isHold = /authorization/i.test(payment.type) && !/authcapture/i.test(payment.type);
    try {
      if (isHold) {
        await authorizePaymentByCode({
          code: payment.code,
          amountCents: payment.amountCents,
          reference: payment.transactionId,
        });
      } else {
        await settlePayment({
          code: payment.code,
          amountCents: payment.amountCents,
          reference: payment.transactionId,
        });
      }
    } catch (error) {
      console.error('Authorize.net webhook update failed:', error);
      return NextResponse.json({ error: 'Could not save the payment.' }, { status: 500 });
    }
  } else {
    console.warn('Authorize.net payment without a booking code:', payment.transactionId);
  }

  return NextResponse.json({ received: true });
}
