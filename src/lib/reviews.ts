import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bookings, clients, notificationLogs, reviews, siteSettings } from '../db/schema.ts';
import { getZonedNow, hoursUntilAppointment } from './booking-logic.ts';
import { addDaysToDateString } from './reminders.ts';
import { sendSms } from './notifications/sms.ts';
import { sendEmail } from './notifications/email.ts';
import type { BookingDogLineItem, ReviewsConfig } from './types.ts';

/** The review settings with every field filled in. */
export const DEFAULT_REVIEWS_CONFIG: ReviewsConfig = {
  enabled: false,
  delayHours: 24,
  askByEmail: true,
  askBySms: false,
  autoPublish: true,
  minRatingToPublish: 4,
};

export function normalizeReviewsConfig(raw: unknown): ReviewsConfig {
  const value = (raw ?? {}) as Partial<ReviewsConfig>;
  const delay = Number(value.delayHours);
  const minRating = Number(value.minRatingToPublish);
  return {
    enabled: Boolean(value.enabled),
    delayHours: Number.isFinite(delay) && delay >= 0 ? Math.round(delay) : DEFAULT_REVIEWS_CONFIG.delayHours,
    askByEmail: value.askByEmail !== false,
    askBySms: value.askBySms === true,
    autoPublish: value.autoPublish !== false,
    minRatingToPublish:
      Number.isFinite(minRating) && minRating >= 1 && minRating <= 5
        ? Math.round(minRating)
        : DEFAULT_REVIEWS_CONFIG.minRatingToPublish,
  };
}

/** A private key for one review link. */
export function newReviewToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

/** The page a client opens from the review email or SMS. */
export function reviewLink(origin: string, token: string): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}/review?t=${encodeURIComponent(token)}`;
}

/**
 * True when the visit ended long enough ago that the ask can go out.
 * A visit that is still running, or one in the future, never qualifies.
 */
export function reviewAskDue({
  hoursUntil,
  durationMinutes,
  delayHours,
}: {
  hoursUntil: number;
  durationMinutes: number;
  delayHours: number;
}): boolean {
  if (!Number.isFinite(hoursUntil) || !Number.isFinite(delayHours)) return false;
  if (delayHours < 0) return false;
  const elapsedHours = -hoursUntil;
  const visitMinutes = Number.isFinite(durationMinutes) ? Math.max(0, durationMinutes) : 0;
  return elapsedHours >= visitMinutes / 60 + delayHours;
}

/**
 * A review shows on the site when the studio publishes everything, or when
 * the star count reaches the studio's own bar.
 */
export function publishable({
  rating,
  autoPublish,
  minRatingToPublish,
}: {
  rating: number;
  autoPublish: boolean;
  minRatingToPublish: number;
}): boolean {
  const stars = Math.round(Number(rating));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) return false;
  if (autoPublish) return stars >= 1;
  return stars >= Math.min(5, Math.max(1, Math.round(minRatingToPublish)));
}

export interface ReviewRequestResult {
  scanned: number;
  requested: number;
  skipped: number;
  failed: number;
}

/** How many review asks one job run may send. */
export const MAX_REVIEW_REQUESTS_PER_RUN = 20;

function moneyFree(dogName: string): string {
  return dogName || 'your dog';
}

/** The email text for the ask. */
export function buildReviewEmail({
  studioName,
  dogName,
  link,
}: {
  studioName: string;
  dogName: string;
  link: string;
}): { subject: string; text: string } {
  const studio = studioName || 'the studio';
  return {
    subject: `How was ${moneyFree(dogName)}'s groom?`,
    text: [
      `Thank you for visiting ${studio}.`,
      '',
      `We would love to hear how ${moneyFree(dogName)}'s groom went.`,
      'It takes one minute, and it helps other dog owners choose us.',
      '',
      link,
      '',
      'Thank you.',
      studio,
    ].join('\n'),
  };
}

/** The SMS text for the ask. It stays short on purpose. */
export function buildReviewSms({
  studioName,
  dogName,
  link,
}: {
  studioName: string;
  dogName: string;
  link: string;
}): string {
  const studio = studioName || 'the studio';
  return `${studio}: how was ${moneyFree(dogName)}'s groom? Leave a review: ${link}`;
}

/**
 * Sends the review ask for visits that finished `delayHours` ago and have no
 * review yet. Safe to run again: a visit is only asked once, and a message
 * that did not go out is retried on the next run.
 */
export async function sendDueReviewRequests(
  options: { now?: Date } = {},
): Promise<ReviewRequestResult> {
  const empty: ReviewRequestResult = { scanned: 0, requested: 0, skipped: 0, failed: 0 };
  const [settings] = await db.select().from(siteSettings).limit(1);
  const config = normalizeReviewsConfig(settings?.reviewsConfig);
  if (!config.enabled) return empty;

  const studioName = settings?.businessName ?? '';
  const origin = (process.env['APP_URL'] ?? '').replace(/\/+$/, '');
  const studioNow = getZonedNow(settings?.timezone ?? 'UTC', options.now ?? new Date());
  const earliest = addDaysToDateString(studioNow.date, -14);

  const rows = await db
    .select({ booking: bookings, client: clients })
    .from(bookings)
    .innerJoin(clients, eq(bookings.clientId, clients.id))
    .where(
      and(
        eq(bookings.status, 'completed'),
        gte(bookings.appointmentDate, earliest),
        lte(bookings.appointmentDate, studioNow.date),
      ),
    );

  const due = rows.filter(({ booking }) =>
    reviewAskDue({
      hoursUntil: hoursUntilAppointment(
        booking.appointmentDate,
        booking.appointmentTime,
        studioNow,
      ),
      durationMinutes: booking.totalDurationMinutes,
      delayHours: config.delayHours,
    }),
  );

  const result: ReviewRequestResult = { ...empty, scanned: rows.length };
  if (due.length === 0) return result;

  const codes = due.map(({ booking }) => booking.bookingCode);
  const existing = await db.select().from(reviews).where(inArray(reviews.bookingCode, codes));
  const byCode = new Map(existing.map((row) => [row.bookingCode, row]));

  for (const { booking, client } of due.slice(0, MAX_REVIEW_REQUESTS_PER_RUN)) {
    const already = byCode.get(booking.bookingCode);
    if (already && (already.requestedAt || already.submittedAt)) {
      result.skipped += 1;
      continue;
    }

    try {
      let review = already;
      if (!review) {
        const items = (booking.items ?? []) as BookingDogLineItem[];
        const [created] = await db
          .insert(reviews)
          .values({
            bookingCode: booking.bookingCode,
            clientId: booking.clientId,
            authorName: client.fullName,
            dogName: items[0]?.dogName ?? '',
            token: newReviewToken(),
          })
          .returning();
        review = created;
      }
      if (!review) {
        result.failed += 1;
        continue;
      }

      const link = reviewLink(origin, review.token);
      const dogName = review.dogName || 'your dog';
      let delivered = false;

      if (config.askByEmail && client.email) {
        const mail = buildReviewEmail({ studioName, dogName, link });
        const sent = await sendEmail({
          to: client.email,
          subject: mail.subject,
          text: mail.text,
          fromName: studioName,
        });
        await db.insert(notificationLogs).values({
          bookingId: booking.id,
          channel: 'email',
          type: 'review_request',
          recipient: client.email,
          subjectOrPreview: mail.subject,
          status: sent.status,
        });
        if (sent.status === 'sent') delivered = true;
      }

      if (config.askBySms && client.smsOptIn && client.phone) {
        const text = buildReviewSms({ studioName, dogName, link });
        const sent = await sendSms({ to: client.phone, body: text });
        await db.insert(notificationLogs).values({
          bookingId: booking.id,
          channel: 'sms',
          type: 'review_request',
          recipient: client.phone,
          subjectOrPreview: text,
          status: sent.status,
        });
        if (sent.status === 'sent') delivered = true;
      }

      if (!config.askByEmail && !config.askBySms) {
        result.skipped += 1;
        continue;
      }

      if (delivered) {
        await db
          .update(reviews)
          .set({ requestedAt: new Date() })
          .where(eq(reviews.id, review.id));
        result.requested += 1;
      } else {
        // Nothing went out. The next run tries again with the same link.
        result.failed += 1;
      }
    } catch (error) {
      console.error(`Review request failed for booking ${booking.bookingCode}:`, error);
      result.failed += 1;
    }
  }

  return result;
}

/** Published reviews, newest first. */
export async function listPublishedReviews(
  limit = 24,
): Promise<Array<{ id: number; authorName: string; dogName: string; rating: number; body: string; submittedAt: string | null }>> {
  const rows = await db
    .select()
    .from(reviews)
    .where(eq(reviews.published, true))
    .orderBy(desc(reviews.submittedAt), desc(reviews.id))
    .limit(Math.min(Math.max(limit, 1), 100));
  return rows.map((row) => ({
    id: row.id,
    authorName: row.authorName,
    dogName: row.dogName,
    rating: row.rating,
    body: row.body,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
  }));
}

export interface PublicReviewSummary {
  reviews: Array<{
    id: number;
    authorName: string;
    dogName: string;
    rating: number;
    body: string;
    submittedAt: string | null;
  }>;
  count: number;
  averageRating: number;
}

/** The public review list with its average star count. */
export async function publicReviewSummary(limit = 24): Promise<PublicReviewSummary> {
  const items = await listPublishedReviews(limit);
  const total = items.reduce((sum, item) => sum + item.rating, 0);
  return {
    reviews: items,
    count: items.length,
    averageRating: items.length ? Math.round((total / items.length) * 10) / 10 : 0,
  };
}

/** Every review, for the admin panel. */
export async function listReviews(limit = 200) {
  const rows = await db
    .select()
    .from(reviews)
    .orderBy(desc(reviews.createdAt))
    .limit(Math.min(Math.max(limit, 1), 500));
  return rows.map((row) => ({
    id: row.id,
    bookingCode: row.bookingCode,
    authorName: row.authorName,
    dogName: row.dogName,
    rating: row.rating,
    body: row.body,
    published: row.published,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Shows or hides one review. */
export async function setReviewPublished(id: number, published: boolean): Promise<boolean> {
  const [updated] = await db
    .update(reviews)
    .set({ published })
    .where(eq(reviews.id, id))
    .returning({ id: reviews.id });
  return Boolean(updated);
}
