import { NextResponse } from 'next/server';
import { getSecret } from '../../../../../src/lib/secrets.ts';
import {
  BOOKING_CODE_PATTERN,
  hostedPaymentPageRequest,
  hostedPaymentPageUrl,
  requestHostedToken,
} from '../../../../../src/lib/payments/authorize-net.ts';
import { findBookingByCode, simplePage } from '../../../../../src/lib/payments/shared.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function withStatus(response: Response, status: number): Response {
  return new Response(response.body, { status, headers: response.headers });
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
}

/**
 * Opens the Authorize.net hosted card form for one booking.
 * The link is short-lived, so the token is made here and not stored.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
  const sandbox = url.searchParams.get('sandbox') === '1';
  // auth=1 holds the money now and charges it at pickup.
  const authorizeOnly = url.searchParams.get('auth') === '1';
  const origin = (process.env['APP_URL'] ?? url.origin).replace(/\/+$/, '');

  if (!BOOKING_CODE_PATTERN.test(code)) {
    return withStatus(
      simplePage('Booking not found', 'That payment link is not valid.', `${origin}/booking`),
      400,
    );
  }

  const booking = await findBookingByCode(code);
  if (!booking) {
    return withStatus(
      simplePage('Booking not found', 'We could not find that booking.', `${origin}/booking`),
      404,
    );
  }

  const [loginId, transactionKey] = await Promise.all([
    getSecret('AUTHORIZE_NET_API_LOGIN_ID'),
    getSecret('AUTHORIZE_NET_TRANSACTION_KEY'),
  ]);
  if (!loginId || !transactionKey) {
    return withStatus(
      simplePage(
        'Card payment is not set up',
        'The studio must add its Authorize.net keys in the admin panel.',
        `${origin}/booking`,
      ),
      503,
    );
  }

  // A deposit link may ask for less than the full total, never more.
  const requested = Number(url.searchParams.get('amount') ?? '');
  const amountCents =
    Number.isFinite(requested) && requested > 0
      ? Math.min(Math.round(requested), booking.totalCents)
      : booking.totalCents;

  const body = hostedPaymentPageRequest({
    loginId,
    transactionKey,
    amountCents,
    currency: 'USD',
    bookingCode: booking.bookingCode,
    description: `Grooming booking ${booking.bookingCode}`,
    customerEmail: '',
    origin,
    authorizeOnly,
  });

  const token = await requestHostedToken({ sandbox, body });
  if (!token) {
    return withStatus(
      simplePage(
        'Payment could not start',
        'Please try again in a moment, or choose another payment method.',
        `${origin}/booking?code=${encodeURIComponent(code)}`,
      ),
      502,
    );
  }

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Opening the secure card form</title></head><body><p>Opening the secure card form…</p><form id="anet-form" method="post" action="${esc(hostedPaymentPageUrl(sandbox))}"><input type="hidden" name="token" value="${esc(token)}"><noscript><button type="submit">Continue to payment</button></noscript></form><script>document.getElementById('anet-form').submit();</script></body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
