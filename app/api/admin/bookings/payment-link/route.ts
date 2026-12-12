import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { bookings, clients, siteSettings } from '../../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../../src/lib/audit.ts';
import { createCheckoutSession } from '../../../../../src/lib/payments/stripe.ts';
import { createPaypalCheckout } from '../../../../../src/lib/payments/paypal.ts';
import { createCashAppCheckout } from '../../../../../src/lib/payments/cashapp.ts';
import { createAchCheckout } from '../../../../../src/lib/payments/ach.ts';
import type { PaymentConfig, PaymentGatewayId } from '../../../../../src/lib/types.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Makes a fresh checkout link for the money still owed on a booking. The
 * studio can send it now, or at pickup when the studio takes payment then.
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { id?: number };
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Booking id required' }, { status: 400 });
    }

    const rows = await db
      .select({ booking: bookings, client: clients })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(eq(bookings.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

    const { booking, client } = row;
    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const gateway = booking.paymentGateway as PaymentGatewayId;

    if (gateway === 'pay_at_studio') {
      return NextResponse.json(
        { error: 'This visit is paid at the studio. Take the payment in person.' },
        { status: 400 },
      );
    }

    // A hold is charged with the Charge now button, not with a new link.
    if (booking.paymentStatus === 'authorized') {
      return NextResponse.json(
        { error: 'The card already holds the money. Use Charge now.' },
        { status: 400 },
      );
    }

    // Prepaid credit already covers part of the visit, so it is never billed.
    const outstanding = Math.max(
      0,
      booking.totalCents - booking.amountPaidCents - booking.creditAppliedCents,
    );
    if (outstanding <= 0) {
      return NextResponse.json({ error: 'Nothing is owed on this booking.' }, { status: 400 });
    }

    const paymentConfig = settingsRow?.paymentConfig as PaymentConfig | undefined;
    const sandbox = paymentConfig?.gateways?.[gateway]?.mode === 'sandbox';
    const origin =
      (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || new URL(req.url).origin;
    const items = (booking.items ?? []) as Array<{ serviceName?: string }>;
    const description = `${items.map((item) => item.serviceName ?? 'Grooming').join(' + ')} for ${booking.bookingCode}`;
    const currency = settingsRow?.currency ?? 'USD';

    let url: string | null = null;

    if (gateway === 'stripe') {
      const session = await createCheckoutSession({
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        amountCents: outstanding,
        currency,
        description,
        customerEmail: client.email,
        origin,
        paymentKind: 'full',
      });
      url = session?.url ?? null;
    } else if (gateway === 'authorize_net') {
      url = `${origin}/api/payments/authorize-net/start?code=${encodeURIComponent(booking.bookingCode)}&amount=${outstanding}${sandbox ? '&sandbox=1' : ''}`;
    } else {
      const request = {
        bookingCode: booking.bookingCode,
        amountCents: outstanding,
        currency,
        description,
        customerEmail: client.email,
        origin,
        sandbox,
      };
      if (gateway === 'paypal' || gateway === 'venmo') url = await createPaypalCheckout(request);
      else if (gateway === 'cashapp') url = await createCashAppCheckout(request);
      else if (gateway === 'ach') url = await createAchCheckout(request);
    }

    if (!url) {
      return NextResponse.json(
        { error: 'The payment page could not open. Check the gateway keys.' },
        { status: 502 },
      );
    }

    await recordAudit({
      actor: admin.email,
      action: 'booking.payment_link',
      target: booking.bookingCode,
      detail: { amountCents: outstanding, gateway },
    });

    return NextResponse.json({ url, amountCents: outstanding });
  } catch (error) {
    console.error('Admin payment link error:', error);
    return NextResponse.json({ error: 'The payment link could not be made.' }, { status: 500 });
  }
}
