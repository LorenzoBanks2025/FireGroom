import { NextResponse } from 'next/server';
import { findBookingByToken, dogNamesOf } from '../../../../src/lib/booking-manage.ts';
import { clientKey, rateLimitShared } from '../../../../src/lib/rate-limit.ts';
import { listSharedPhotos } from '../../../../src/lib/photos.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The before and after photos of one visit, for the client who holds the
 * private link. Only photos the studio shared are sent.
 */
export async function GET(req: Request) {
  const limit = rateLimitShared('gallery-view', clientKey(req), 30, 10 * 60_000, 200);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const token = (new URL(req.url).searchParams.get('t') ?? '').trim();
    if (!/^[a-f0-9]{24,64}$/.test(token.toLowerCase())) {
      return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
    }

    const found = await findBookingByToken(token);
    if (!found) {
      return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
    }

    const photos = await listSharedPhotos(found.booking.bookingCode);
    return NextResponse.json({
      bookingCode: found.booking.bookingCode,
      dogs: dogNamesOf(found.booking.items),
      date: found.booking.appointmentDate,
      photos,
    });
  } catch (error) {
    console.error('Public gallery error:', error);
    return NextResponse.json({ error: 'Could not load the photos.' }, { status: 500 });
  }
}
