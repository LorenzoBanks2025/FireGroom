import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { getSecret } from '../../../../../src/lib/secrets.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Which gateways have their keys saved. The admin screens use this to warn
 * before a client reaches a method that cannot take money.
 */
export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [
    stripeKey,
    paypalId,
    paypalSecret,
    squareToken,
    squareLocation,
    anetLogin,
    anetKey,
    goCardlessToken,
  ] = await Promise.all([
    getSecret('STRIPE_SECRET_KEY'),
    getSecret('PAYPAL_CLIENT_ID'),
    getSecret('PAYPAL_CLIENT_SECRET'),
    getSecret('SQUARE_ACCESS_TOKEN'),
    getSecret('SQUARE_LOCATION_ID'),
    getSecret('AUTHORIZE_NET_API_LOGIN_ID'),
    getSecret('AUTHORIZE_NET_TRANSACTION_KEY'),
    getSecret('GOCARDLESS_ACCESS_TOKEN'),
  ]);

  const paypalReady = Boolean(paypalId && paypalSecret);

  return NextResponse.json({
    gateways: {
      stripe: Boolean(stripeKey),
      paypal: paypalReady,
      // Venmo runs inside the PayPal checkout, so it needs the same keys.
      venmo: paypalReady,
      cashapp: Boolean(squareToken && squareLocation),
      authorize_net: Boolean(anetLogin && anetKey),
      ach: Boolean(goCardlessToken),
    },
  });
}
