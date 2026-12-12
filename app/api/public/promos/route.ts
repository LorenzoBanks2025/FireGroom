import { NextResponse } from 'next/server';
import { clientKey, rateLimitShared } from '../../../../src/lib/rate-limit.ts';
import { discountFor, normalizePromoCode } from '../../../../src/lib/promo.ts';
import { findPromo, isNewClientEmail } from '../../../../src/lib/promo-store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Checks one code for the booking page. It never lists the codes, and a wrong
 * code only gets a short sentence. The booking route check is the real one.
 */
export async function POST(req: Request) {
  const limit = rateLimitShared('promo-check', clientKey(req), 20, 10 * 60_000, 200);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many code checks. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      code?: string;
      totalCents?: number;
      email?: string;
    };
    const code = normalizePromoCode(body.code);
    if (!code) {
      return NextResponse.json({ error: 'Type a code first.' }, { status: 400 });
    }

    const promo = await findPromo(code);
    if (!promo) {
      return NextResponse.json({ error: 'That code is not valid.' }, { status: 404 });
    }

    // The email is optional here. Without it a new-client code is shown as
    // valid and the booking route makes the final call.
    const email = (body.email ?? '').trim();
    const isNewClient = email ? await isNewClientEmail(email) : undefined;

    const result = discountFor({
      promo,
      totalCents: Number(body.totalCents) || 0,
      ...(isNewClient === undefined ? {} : { isNewClient }),
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: 400 });
    }

    return NextResponse.json({
      code: promo.code,
      label: promo.label,
      discountCents: result.discountCents,
      message: result.reason,
    });
  } catch (error) {
    console.error('Promo check error:', error);
    return NextResponse.json({ error: 'That code could not be checked.' }, { status: 500 });
  }
}
