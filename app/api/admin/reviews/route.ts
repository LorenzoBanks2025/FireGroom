import { NextResponse } from 'next/server';
import { recordAudit } from '../../../../src/lib/audit.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { listReviews, setReviewPublished } from '../../../../src/lib/reviews.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const reviews = await listReviews();
    return NextResponse.json({ reviews });
  } catch (error) {
    console.error('Admin reviews list error:', error);
    return NextResponse.json({ error: 'Could not load reviews.' }, { status: 500 });
  }
}

/** Shows or hides one review on the public site. */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      id?: number;
      published?: boolean;
    };
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Review id required.' }, { status: 400 });
    }
    if (typeof body.published !== 'boolean') {
      return NextResponse.json({ error: 'Say if the review is public.' }, { status: 400 });
    }

    const ok = await setReviewPublished(id, body.published);
    if (!ok) {
      return NextResponse.json({ error: 'Review not found.' }, { status: 404 });
    }

    await recordAudit({
      actor: admin.email,
      action: body.published ? 'review.publish' : 'review.hide',
      target: String(id),
    });

    return NextResponse.json({ ok: true, reviews: await listReviews() });
  } catch (error) {
    console.error('Admin review update error:', error);
    return NextResponse.json({ error: 'The review did not change.' }, { status: 500 });
  }
}
