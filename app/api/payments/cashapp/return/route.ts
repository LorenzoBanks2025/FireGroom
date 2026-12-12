import { NextResponse } from 'next/server';
import { bookingReturnUrl } from '../../../../../src/lib/payments/shared.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Square sends the client here after the hosted checkout.
 * The money is confirmed by the Square webhook, so this only sends the
 * client back to the booking with a "waiting" state.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || url.origin;

  const target = code
    ? bookingReturnUrl(origin, code, 'pending')
    : `${origin}/booking`;
  return NextResponse.redirect(target, 303);
}
