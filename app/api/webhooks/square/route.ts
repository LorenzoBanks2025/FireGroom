import { NextResponse } from 'next/server';
import { getSecret } from '../../../../src/lib/secrets.ts';
import { sendOwnerAlert } from '../../../../src/lib/alerts.ts';
import {
  parseSquareEvent,
  verifySquareSignature,
} from '../../../../src/lib/payments/cashapp.ts';
import {
  findBookingCodeByReference,
  markDisputed,
  recordPaymentEvent,
  settlePayment,
} from '../../../../src/lib/payments/shared.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WEBHOOK_PATH = '/api/webhooks/square';

/**
 * Square marks a Cash App booking paid after a signed webhook arrives. A
 * dispute event flags the booking so the studio sees it at once.
 */
export async function POST(req: Request) {
  const key = await getSecret('SQUARE_WEBHOOK_SIGNATURE_KEY');
  if (!key) {
    return NextResponse.json({ error: 'The Square webhook key is not set.' }, { status: 503 });
  }

  const rawBody = await req.text();
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || new URL(req.url).origin;
  const notificationUrl = `${origin}${WEBHOOK_PATH}`;

  if (
    !verifySquareSignature(
      rawBody,
      req.headers.get('x-square-hmacsha256-signature'),
      key,
      notificationUrl,
    )
  ) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  const event = parseSquareEvent(rawBody);
  if (!event) {
    return NextResponse.json({ received: true });
  }

  const fresh = await recordPaymentEvent({
    provider: 'square',
    eventId: event.eventId,
    type: event.type,
    bookingCode: event.code ?? '',
    status: event.disputed ? 'disputed' : 'paid',
    amountCents: event.amountCents,
  });
  if (!fresh) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    if (event.disputed) {
      const code =
        event.code ||
        (event.paymentId ? ((await findBookingCodeByReference(event.paymentId)) ?? '') : '');
      if (code) await markDisputed(code, event.paymentId);
    } else if (event.code) {
      await settlePayment({
        code: event.code,
        amountCents: event.amountCents,
        reference: event.paymentId,
      });
    }
  } catch (error) {
    // Answer Square with an error so it retries the event.
    console.error('Square webhook update failed:', error);
    void sendOwnerAlert({
      key: `square-webhook:${event.code ?? 'unknown'}`,
      subject: `FireGroom: Square payment not saved (${event.code ?? 'unknown'})`,
      body: [
        'A Square webhook arrived, but the booking was not updated.',
        `Booking: ${event.code ?? 'unknown'}`,
        `Event: ${event.type}`,
        `Reason: ${error instanceof Error ? error.message : String(error)}`,
        '',
        'Square will retry. Check System -> Backups & Error Log if it stays open.',
      ].join('\n'),
    });
    return NextResponse.json({ error: 'Could not save the payment.' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
