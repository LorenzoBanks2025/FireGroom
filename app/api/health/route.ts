import { NextResponse } from 'next/server';
import { desc, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { paymentEvents } from '../../../src/db/schema.ts';
import { getSecret } from '../../../src/lib/secrets.ts';

export const dynamic = 'force-dynamic';

/**
 * One page for a monitor or the owner. It says whether the database answers,
 * which gateways hold keys, and when a provider event last arrived. No secret
 * value ever leaves this route.
 */
export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);

    const [
      stripe,
      paypalId,
      paypalSecret,
      squareToken,
      squareLocation,
      anetLogin,
      anetKey,
      gocardless,
      lastEvent,
    ] = await Promise.all([
      getSecret('STRIPE_SECRET_KEY'),
      getSecret('PAYPAL_CLIENT_ID'),
      getSecret('PAYPAL_CLIENT_SECRET'),
      getSecret('SQUARE_ACCESS_TOKEN'),
      getSecret('SQUARE_LOCATION_ID'),
      getSecret('AUTHORIZE_NET_API_LOGIN_ID'),
      getSecret('AUTHORIZE_NET_TRANSACTION_KEY'),
      getSecret('GOCARDLESS_ACCESS_TOKEN'),
      db
        .select({ createdAt: paymentEvents.createdAt })
        .from(paymentEvents)
        .orderBy(desc(paymentEvents.id))
        .limit(1),
    ]);

    return NextResponse.json({
      status: 'ok',
      service: 'firegroom',
      database: 'ok',
      payments: {
        stripe: Boolean(stripe),
        paypal: Boolean(paypalId && paypalSecret),
        cashapp: Boolean(squareToken && squareLocation),
        authorize_net: Boolean(anetLogin && anetKey),
        ach: Boolean(gocardless),
      },
      webhooks: {
        lastReceivedAt: lastEvent[0]?.createdAt?.toISOString() ?? null,
      },
    });
  } catch (error) {
    console.error('Healthcheck error:', error);
    return NextResponse.json({ status: 'error', database: 'error' }, { status: 503 });
  }
}
