import { NextResponse } from 'next/server';
import { BOOKING_CODE_PATTERN } from '../../../../../src/lib/payments/authorize-net.ts';
import { bookingReturnUrl } from '../../../../../src/lib/payments/shared.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The client lands here from the Authorize.net receipt page. The signed
 * webhook is the only thing that marks a booking paid, so this page just
 * sends the client back to the booking.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
  const origin = (process.env['APP_URL'] ?? url.origin).replace(/\/+$/, '');

  if (!BOOKING_CODE_PATTERN.test(code)) {
    return NextResponse.redirect(`${origin}/booking`, 303);
  }

  return NextResponse.redirect(bookingReturnUrl(origin, code, 'pending'), 303);
}
