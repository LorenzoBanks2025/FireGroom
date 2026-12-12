import { NextResponse } from 'next/server';
import {
  authorizePaypalOrder,
  capturePaypalOrder,
} from '../../../../../src/lib/payments/paypal.ts';
import {
  authorizePaymentByCode,
  bookingReturnUrl,
  recordPaymentEvent,
  settlePayment,
} from '../../../../../src/lib/payments/shared.ts';
import { sendOwnerAlert } from '../../../../../src/lib/alerts.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function originOf(req: Request): string {
  const fromEnv = process.env['APP_URL']?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  return new URL(req.url).origin;
}

/** Booking codes look like FG-1234. */
function pickCode(value: string): string {
  const found = /(FG-\d{4})/i.exec(value ?? '');
  return found?.[1]?.toUpperCase() ?? '';
}

/**
 * PayPal appends its own query string. When our return URL already has one,
 * the result can carry a second "?", so fall back to the raw URL.
 */
function pickToken(value: string): string {
  if (/^[A-Za-z0-9_-]{1,64}$/.test(value ?? '')) return value;
  const found = /[?&]token=([A-Za-z0-9_-]{1,64})/.exec(value ?? '');
  return found?.[1] ?? '';
}

/**
 * PayPal sends the buyer here after the approval page.
 * We capture the order before we say the booking is paid.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code =
    pickCode(url.searchParams.get('code') ?? '') || pickCode(req.url);
  const orderId =
    pickToken(url.searchParams.get('token') ?? '') ||
    pickToken(req.url);
  const sandbox =
    (url.searchParams.get('sandbox') ?? '').startsWith('1') ||
    /[?&]sandbox=1/.test(req.url);
  const origin = originOf(req);

  if (!code) {
    return new NextResponse('Missing booking code.', { status: 400 });
  }

  // No order id means the buyer pressed cancel on the PayPal page.
  if (!orderId) {
    return NextResponse.redirect(bookingReturnUrl(origin, code, 'failed'), 303);
  }

  // auth=1 means the studio only holds the money until pickup.
  const authorizeOnly =
    (url.searchParams.get('auth') ?? '').startsWith('1') || /[?&]auth=1/.test(req.url);

  if (authorizeOnly) {
    const hold = await authorizePaypalOrder({ orderId, sandbox });
    if (hold.ok && hold.code === code) {
      await recordPaymentEvent({
        provider: 'paypal',
        eventId: `authorize:${hold.captureId ?? orderId}`,
        type: 'authorization.created',
        bookingCode: code,
        amountCents: hold.amountCents ?? 0,
      });
      await authorizePaymentByCode({
        code,
        amountCents: hold.amountCents ?? 0,
        reference: hold.captureId ?? orderId,
      });
      return NextResponse.redirect(bookingReturnUrl(origin, code, 'pending'), 303);
    }
    if (!hold.ok) {
      console.error('PayPal authorization failed:', hold.reason);
      void sendOwnerAlert({
        key: `paypal-hold:${code}`,
        subject: `FireGroom: PayPal hold failed (${code})`,
        body: [
          'A client approved a PayPal hold, but the hold did not complete.',
          `Booking: ${code}`,
          `Reason: ${hold.reason ?? 'The provider gave no reason.'}`,
          '',
          'The booking stays unpaid. Ask the client to pay at pickup.',
        ].join('\n'),
      });
    }
    return NextResponse.redirect(bookingReturnUrl(origin, code, 'pending'), 303);
  }

  const result = await capturePaypalOrder({ orderId, sandbox });

  if (result.ok && result.code === code) {
    await recordPaymentEvent({
      provider: 'paypal',
      eventId: `capture:${result.captureId ?? orderId}`,
      type: 'capture.completed',
      bookingCode: code,
      amountCents: result.amountCents ?? 0,
    });
    // The captured amount decides between a deposit and a full payment.
    await settlePayment({
      code,
      amountCents: result.amountCents ?? 0,
      reference: result.captureId ?? orderId,
    });
    return NextResponse.redirect(bookingReturnUrl(origin, code, 'paid'), 303);
  }

  if (result.ok) {
    console.error('PayPal capture code mismatch:', result.code, code);
  } else {
    console.error('PayPal capture failed:', result.reason);
    void sendOwnerAlert({
      key: `paypal-capture:${code}`,
      subject: `FireGroom: PayPal payment not captured (${code})`,
      body: [
        'A client approved a PayPal payment, but the capture failed.',
        `Booking: ${code}`,
        `Reason: ${result.reason ?? 'The provider gave no reason.'}`,
        '',
        'The booking stays unpaid until PayPal confirms the money.',
      ].join('\n'),
    });
  }

  // The money may still settle. Keep the booking unpaid until it does.
  return NextResponse.redirect(bookingReturnUrl(origin, code, 'pending'), 303);
}
