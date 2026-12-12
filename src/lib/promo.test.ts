import assert from 'node:assert/strict';
import test from 'node:test';
import {
  discountFor,
  normalizePromoCode,
  usesLeft,
  type PromoRule,
} from './promo.ts';

const NOW = new Date('2026-06-15T12:00:00Z');

function promo(overrides: Partial<PromoRule> = {}): PromoRule {
  return {
    code: 'FIRST10',
    label: 'First visit',
    kind: 'percent',
    value: 10,
    minTotalCents: 0,
    startsAt: null,
    endsAt: null,
    maxUses: 0,
    uses: 0,
    audience: 'all',
    active: true,
    ...overrides,
  };
}

test('a code is upper case and has no stray characters', () => {
  assert.equal(normalizePromoCode('  first10 '), 'FIRST10');
  assert.equal(normalizePromoCode('save 20%!'), 'SAVE20');
  assert.equal(normalizePromoCode(null), '');
  assert.equal(normalizePromoCode(42), '');
});

test('ten percent of a visit is rounded down to whole cents', () => {
  const result = discountFor({ promo: promo(), totalCents: 8055, now: NOW });
  assert.equal(result.ok, true);
  assert.equal(result.discountCents, 805);
});

test('a fixed amount is capped at the visit total', () => {
  const result = discountFor({
    promo: promo({ kind: 'amount', value: 5000 }),
    totalCents: 2500,
    now: NOW,
  });
  assert.equal(result.ok, true);
  assert.equal(result.discountCents, 2500);
});

test('a missing or inactive code is refused with a reason', () => {
  assert.equal(discountFor({ promo: null, totalCents: 8000, now: NOW }).ok, false);
  const off = discountFor({ promo: promo({ active: false }), totalCents: 8000, now: NOW });
  assert.equal(off.ok, false);
  assert.match(off.reason, /not active/);
});

test('the start and end dates are respected', () => {
  const future = discountFor({
    promo: promo({ startsAt: '2026-07-01T00:00:00Z' }),
    totalCents: 8000,
    now: NOW,
  });
  assert.equal(future.ok, false);
  assert.match(future.reason, /not open yet/);

  const past = discountFor({
    promo: promo({ endsAt: '2026-06-01T00:00:00Z' }),
    totalCents: 8000,
    now: NOW,
  });
  assert.equal(past.ok, false);
  assert.match(past.reason, /ended/);
});

test('the use limit stops a code', () => {
  const result = discountFor({
    promo: promo({ maxUses: 5, uses: 5 }),
    totalCents: 8000,
    now: NOW,
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /maximum/);
});

test('a new client only code refuses a returning client', () => {
  const result = discountFor({
    promo: promo({ audience: 'new_clients' }),
    totalCents: 8000,
    isNewClient: false,
    now: NOW,
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /new clients/);
});

test('the minimum spend is checked before the discount', () => {
  const result = discountFor({
    promo: promo({ minTotalCents: 10000 }),
    totalCents: 8000,
    now: NOW,
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /\$100\.00/);
});

test('a zero value code takes nothing off and is refused', () => {
  const result = discountFor({
    promo: promo({ kind: 'amount', value: 0 }),
    totalCents: 8000,
    now: NOW,
  });
  assert.equal(result.ok, false);
});

test('a hundred percent code never makes the total negative', () => {
  const result = discountFor({
    promo: promo({ value: 100 }),
    totalCents: 4321,
    now: NOW,
  });
  assert.equal(result.ok, true);
  assert.equal(result.discountCents, 4321);
});

test('uses left reads the limit', () => {
  assert.equal(usesLeft({ maxUses: 0, uses: 9 }), -1);
  assert.equal(usesLeft({ maxUses: 10, uses: 4 }), 6);
  assert.equal(usesLeft({ maxUses: 3, uses: 5 }), 0);
});
