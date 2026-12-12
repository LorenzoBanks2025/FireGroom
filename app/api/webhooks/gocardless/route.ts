import { NextResponse } from 'next/server';
import { getSecret } from '../../../../src/lib/secrets.ts';
import { sendOwnerAlert } from '../../../../src/lib/alerts.ts';
import {
  findBookingCodeByReference,
  markDisputed,
  recordPaymentEvent,
  settlePayment,
} from '../../../../src/lib/payments/shared.ts';
import {
  bookingCodeFromPayment,
  fetchPayment,
  isPaidStatus,
  paymentIdFromEvent,
  verifyWebhookSignature,
} from '../../../../src/lib/payments/ach.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Actions that mean the bank debit went through. */
const PAID_ACTIONS = ['payments.confirmed', 'payments.paid_out'];
/** Actions that mean the bank took the money back. */
const CHARGEBACK_ACTIONS = ['payments.charged_back', 'payments.chargeback_created'];

interface GoCardlessEvent {
  id?: string;
  action?: string;
  resource_type?: string;
  links?: { payment?: string };
}

/** Reads the event ids from the body so each one is handled once. */
function eventIds(rawBody: string): GoCardlessEvent[] {
  try {
    const parsed = JSON.parse(rawBody) as { events?: GoCardlessEvent[] };
    return parsed.events ?? [];
  } catch {
    return [];
  }
}

/**
 * GoCardless webhook. It marks the booking paid as soon as the bank confirms
 * the debit, even when the client never returns to the site.
 */
export async function POST(req: Request) {
  const secret = await getSecret('GOCARDLESS_WEBHOOK_SECRET');
  if (!secret) {
    return NextResponse.json(
      { error: 'GoCardless webhook is not configured.' },
      { status: 503 },
    );
  }

  const rawBody = await req.text();
  if (!verifyWebhookSignature(rawBody, req.headers.get('webhook-signature'), secret)) {
    // GoCardless asks for 498 when the signature does not match.
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 498 });
  }

  const sandbox = process.env['GOCARDLESS_ENVIRONMENT'] === 'sandbox';
  const actions = eventIds(rawBody);

  try {
    for (const action of PAID_ACTIONS) {
      const paymentId = paymentIdFromEvent(rawBody, action);
      if (!paymentId) continue;

      const payment = await fetchPayment({ paymentId, sandbox });
      if (!payment || !isPaidStatus(payment.status)) continue;

      const eventId =
        actions.find((e) => (e.action ?? '').toLowerCase() === action.replace(/^payments\./i, ''))?.id ??
        `${action}:${paymentId}`;
      const fresh = await recordPaymentEvent({
        provider: 'gocardless',
        eventId,
        type: action,
        bookingCode: bookingCodeFromPayment(payment) ?? '',
        status: payment.status ?? '',
        amountCents: payment.amountCents,
      });
      if (!fresh) continue;

      const code = bookingCodeFromPayment(payment);
      if (code) {
        await settlePayment({
          code,
          amountCents: payment.amountCents,
          reference: payment.id,
        });
      }
    }

    for (const action of CHARGEBACK_ACTIONS) {
      const paymentId = paymentIdFromEvent(rawBody, action);
      if (!paymentId) continue;
      const code = await findBookingCodeByReference(paymentId);
      if (code) await markDisputed(code, paymentId);
    }
  } catch (error) {
    // The webhook answers 200 below so GoCardless stops retrying a broken
    // body. The error is logged for the studio, and the owner gets a note
    // because a bank payment may now be missing from the calendar.
    console.error('GoCardless webhook error:', error);
    void sendOwnerAlert({
      key: 'gocardless-webhook',
      subject: 'FireGroom: GoCardless payment not saved',
      body: [
        'A GoCardless webhook arrived, but the booking was not updated.',
        `Reason: ${error instanceof Error ? error.message : String(error)}`,
        '',
        'Check the bank payment against the booking list today.',
      ].join('\n'),
    });
  }

  return NextResponse.json({ received: true });
}
