import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { reviews, siteSettings } from '../../../../src/db/schema.ts';
import { clientKey, rateLimitShared } from '../../../../src/lib/rate-limit.ts';
import {
  normalizeReviewsConfig,
  publicReviewSummary,
  publishable,
} from '../../../../src/lib/reviews.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TOKEN_PATTERN = /^[0-9a-f]{48}$/;

/** Published reviews, for the public site. */
export async function GET() {
  try {
    const [settings] = await db
      .select({ reviewsConfig: siteSettings.reviewsConfig })
      .from(siteSettings)
      .limit(1);
    const config = normalizeReviewsConfig(settings?.reviewsConfig);
    if (!config.enabled) {
      return NextResponse.json(
        { reviews: [], count: 0, averageRating: 0 },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const summary = await publicReviewSummary(24);
    return NextResponse.json(summary, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Public reviews error:', error);
    return NextResponse.json({ error: 'Could not load reviews.' }, { status: 500 });
  }
}

/** One review, sent from the private link. A link works once. */
export async function POST(req: Request) {
  const limit = rateLimitShared('review', clientKey(req), 5, 10 * 60_000, 30);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      token?: string;
      rating?: number;
      body?: string;
      authorName?: string;
    };

    const token = (body.token ?? '').trim();
    if (!TOKEN_PATTERN.test(token)) {
      return NextResponse.json({ error: 'This review link is not valid.' }, { status: 400 });
    }

    const rating = Math.round(Number(body.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Choose a star rating from 1 to 5.' }, { status: 400 });
    }

    const text = (body.body ?? '').trim().slice(0, 1000);
    const authorName = (body.authorName ?? '').trim().slice(0, 80);

    const [review] = await db
      .select()
      .from(reviews)
      .where(eq(reviews.token, token))
      .limit(1);
    if (!review) {
      return NextResponse.json({ error: 'This review link is not valid.' }, { status: 404 });
    }
    if (review.submittedAt) {
      return NextResponse.json({ error: 'This review was already sent. Thank you.' }, { status: 409 });
    }

    const [settings] = await db
      .select({ reviewsConfig: siteSettings.reviewsConfig })
      .from(siteSettings)
      .limit(1);
    const config = normalizeReviewsConfig(settings?.reviewsConfig);

    const published = publishable({
      rating,
      autoPublish: config.autoPublish,
      minRatingToPublish: config.minRatingToPublish,
    });

    await db
      .update(reviews)
      .set({
        rating,
        body: text,
        authorName: authorName || review.authorName,
        published,
        submittedAt: new Date(),
      })
      .where(eq(reviews.id, review.id));

    return NextResponse.json({ ok: true, published });
  } catch (error) {
    console.error('Review submit error:', error);
    return NextResponse.json({ error: 'The review did not save. Please try again.' }, { status: 500 });
  }
}
