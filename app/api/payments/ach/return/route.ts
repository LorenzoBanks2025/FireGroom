import { NextResponse } from 'next/server';
import {
  bookingReturnUrl,
  recordPaymentEvent,
  settlePayment,
  simplePage,
} from '../../../../../src/lib/payments/shared.ts';
import {
  bookingCodeFromPayment,
  fetchBillingRequestPaymentId,
  fetchPayment,
  isPaidStatus,
} from '../../../../../src/lib/payments/ach.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Where GoCardless sends the client after the bank authorisation.
 * We read the real payment state from GoCardless, so a changed URL cannot
 * mark a booking paid.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
  const billingRequestId = (url.searchParams.get('billing_request') ?? '').trim();
  const sandbox =
    url.searchParams.get('mode') === 'sandbox' ||
    process.env['GOCARDLESS_ENVIRONMENT'] === 'sandbox';
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || url.origin;

  if (!code) {
    return simplePage(
      'Payment',
      'We could not match this payment to a booking. Please contact the studio.',
      '/booking',
    );
  }

  if (!billingRequestId) {
    return NextResponse.redirect(new URL(bookingReturnUrl(origin, code, 'failed')), 303);
  }

  try {
    const paymentId = await fetchBillingRequestPaymentId({ billingRequestId, sandbox });
    if (!paymentId) {
      // The flow may still be finishing. The webhook settles the booking.
      return NextResponse.redirect(new URL(bookingReturnUrl(origin, code, 'pending')), 303);
    }

    const payment = await fetchPayment({ paymentId, sandbox });
    if (!payment) {
      return NextResponse.redirect(new URL(bookingReturnUrl(origin, code, 'pending')), 303);
    }

    const paymentCode = bookingCodeFromPayment(payment);
    const belongsToThisBooking = !paymentCode || paymentCode === code;
    const paid = isPaidStatus(payment.status) && belongsToThisBooking;

    if (paid) {
      await recordPaymentEvent({
        provider: 'gocardless',
        eventId: `return:${payment.id}`,
        type: 'return.confirmed',
        bookingCode: code,
        status: payment.status ?? '',
        amountCents: payment.amountCents,
      });
      // A part payment marks the booking as a deposit.
      await settlePayment({
        code,
        amountCents: payment.amountCents,
        reference: payment.id,
      });
    }

    return NextResponse.redirect(
      new URL(bookingReturnUrl(origin, code, paid ? 'paid' : 'pending')),
      303,
    );
  } catch (error) {
    console.error('GoCardless return error:', error);
    return NextResponse.redirect(new URL(bookingReturnUrl(origin, code, 'pending')), 303);
  }
}
