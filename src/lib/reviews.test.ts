import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_REVIEWS_CONFIG,
  buildReviewEmail,
  buildReviewSms,
  newReviewToken,
  normalizeReviewsConfig,
  publishable,
  reviewAskDue,
  reviewLink,
} from './reviews.ts';

test('a review token is random, 48 characters and not repeated', () => {
  const first = newReviewToken();
  const second = newReviewToken();
  assert.equal(first.length, 48);
  assert.match(first, /^[0-9a-f]+$/);
  assert.notEqual(first, second);
});

test('the review link keeps the token and drops a trailing slash', () => {
  assert.equal(reviewLink('https://studio.example', 'abc'), 'https://studio.example/review?t=abc');
  assert.equal(reviewLink('https://studio.example/', 'a b'), 'https://studio.example/review?t=a%20b');
});

test('the ask waits for the visit to end plus the delay', () => {
  // A 60 minute visit that started 30 hours ago, with a 24 hour delay.
  assert.equal(reviewAskDue({ hoursUntil: -30, durationMinutes: 60, delayHours: 24 }), true);
  // 24 hours after the start is not enough for a 60 minute visit.
  assert.equal(reviewAskDue({ hoursUntil: -24, durationMinutes: 60, delayHours: 24 }), false);
  // Still running.
  assert.equal(reviewAskDue({ hoursUntil: -0.5, durationMinutes: 60, delayHours: 0 }), false);
  // In the future.
  assert.equal(reviewAskDue({ hoursUntil: 5, durationMinutes: 60, delayHours: 0 }), false);
  // A zero delay asks as soon as the visit ends.
  assert.equal(reviewAskDue({ hoursUntil: -1, durationMinutes: 60, delayHours: 0 }), true);
  assert.equal(reviewAskDue({ hoursUntil: Number.NaN, durationMinutes: 60, delayHours: 0 }), false);
});

test('a review publishes by the studio rule', () => {
  assert.equal(publishable({ rating: 5, autoPublish: true, minRatingToPublish: 4 }), true);
  assert.equal(publishable({ rating: 2, autoPublish: true, minRatingToPublish: 4 }), true);
  assert.equal(publishable({ rating: 2, autoPublish: false, minRatingToPublish: 4 }), false);
  assert.equal(publishable({ rating: 4, autoPublish: false, minRatingToPublish: 4 }), true);
  assert.equal(publishable({ rating: 0, autoPublish: true, minRatingToPublish: 1 }), false);
  assert.equal(publishable({ rating: 6, autoPublish: true, minRatingToPublish: 1 }), false);
});

test('review settings fill in sane values', () => {
  assert.deepEqual(normalizeReviewsConfig(null), DEFAULT_REVIEWS_CONFIG);
  const filled = normalizeReviewsConfig({
    enabled: true,
    delayHours: '48',
    askByEmail: false,
    askBySms: true,
    autoPublish: false,
    minRatingToPublish: 5,
  });
  assert.equal(filled.enabled, true);
  assert.equal(filled.delayHours, 48);
  assert.equal(filled.askByEmail, false);
  assert.equal(filled.askBySms, true);
  assert.equal(filled.autoPublish, false);
  assert.equal(filled.minRatingToPublish, 5);
  // Out of range values fall back.
  assert.equal(normalizeReviewsConfig({ minRatingToPublish: 9 }).minRatingToPublish, 4);
  assert.equal(normalizeReviewsConfig({ delayHours: -3 }).delayHours, 24);
});

test('the ask text names the dog and carries the link', () => {
  const mail = buildReviewEmail({
    studioName: 'Bramble & Co',
    dogName: 'Mochi',
    link: 'https://studio.example/review?t=abc',
  });
  assert.match(mail.subject, /Mochi/);
  assert.match(mail.text, /Bramble & Co/);
  assert.match(mail.text, /https:\/\/studio\.example\/review\?t=abc/);

  const sms = buildReviewSms({ studioName: '', dogName: '', link: 'L' });
  assert.match(sms, /the studio/);
  assert.match(sms, /your dog/);
});
