import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CREDITS_CONFIG,
  creditIsUsable,
  expiryDate,
  newCreditCode,
  normalizeCreditsConfig,
  refundCredit,
  spendCredit,
} from './credits-rules.ts';

test('a credit code has a fixed shape and no look-alike letters', () => {
  for (let i = 0; i < 50; i += 1) {
    const code = newCreditCode();
    assert.match(code, /^FGGC-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    assert.ok(!/[O0I1]/.test(code.slice(5)));
  }
});

test('the code uses the random bytes it is given', () => {
  const code = newCreditCode(() => Buffer.from([0, 1, 2, 3]));
  assert.equal(code, 'FGGC-ABCD');
});

test('a part spend takes only what the visit needs', () => {
  const result = spendCredit({ balanceCents: 12000, amountCents: 3500 });
  assert.equal(result.appliedCents, 3500);
  assert.equal(result.newBalanceCents, 8500);
});

test('a full spend empties the credit', () => {
  const result = spendCredit({ balanceCents: 4000, amountCents: 9000 });
  assert.equal(result.appliedCents, 4000);
  assert.equal(result.newBalanceCents, 0);
});

test('a credit never goes below zero and never overspends', () => {
  const empty = spendCredit({ balanceCents: 0, amountCents: 9000 });
  assert.equal(empty.appliedCents, 0);
  assert.equal(empty.newBalanceCents, 0);

  const negative = spendCredit({ balanceCents: -500, amountCents: 1000 });
  assert.equal(negative.appliedCents, 0);
  assert.equal(negative.newBalanceCents, 0);

  const nothingOwed = spendCredit({ balanceCents: 5000, amountCents: 0 });
  assert.equal(nothingOwed.appliedCents, 0);
  assert.equal(nothingOwed.newBalanceCents, 5000);
});

test('a return never puts more on the credit than it was worth', () => {
  const back = refundCredit({ balanceCents: 1000, amountCents: 2000, maxCents: 2500 });
  assert.equal(back.appliedCents, 1500);
  assert.equal(back.newBalanceCents, 2500);

  const over = refundCredit({ balanceCents: 2500, amountCents: 2000, maxCents: 2500 });
  assert.equal(over.appliedCents, 0);
  assert.equal(over.newBalanceCents, 2500);
});

test('an expired or empty credit cannot be spent', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  assert.equal(creditIsUsable({ balanceCents: 5000, expiresAt: '2026-07-01T00:00:00Z' }, now), true);
  assert.equal(creditIsUsable({ balanceCents: 5000, expiresAt: '2026-05-01T00:00:00Z' }, now), false);
  assert.equal(creditIsUsable({ balanceCents: 0 }, now), false);
  assert.equal(creditIsUsable({ balanceCents: 5000, expiresAt: null }, now), true);
});

test('the expiry date follows the months in the settings', () => {
  const now = new Date('2026-01-31T10:00:00Z');
  const soon = expiryDate(2, now);
  assert.ok(soon);
  assert.equal(soon.getUTCMonth(), 2);
  assert.equal(expiryDate(0, now), null);
});

test('a saved config with missing keys gets safe values', () => {
  assert.deepEqual(normalizeCreditsConfig({}), DEFAULT_CREDITS_CONFIG);
  const saved = normalizeCreditsConfig({
    enabled: true,
    allowGiftCards: true,
    expiryMonths: '24',
  });
  assert.deepEqual(saved, { enabled: true, allowGiftCards: true, expiryMonths: 24 });
  assert.equal(normalizeCreditsConfig({ expiryMonths: -5 }).expiryMonths, 12);
});
