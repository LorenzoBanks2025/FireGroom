import test from 'node:test';
import assert from 'node:assert/strict';
import { canClientChange, refundDecision } from './booking-manage.ts';

const now = { date: '2026-01-10', minutes: 9 * 60 };

test('a visit outside the window can be cancelled and moved', () => {
  const result = canClientChange(
    { appointmentDate: '2026-01-12', appointmentTime: '10:00', status: 'confirmed' },
    24,
    now,
  );
  assert.equal(result.cancel, true);
  assert.equal(result.reschedule, true);
});

test('a visit inside the window cannot be changed online', () => {
  const result = canClientChange(
    { appointmentDate: '2026-01-10', appointmentTime: '15:00', status: 'confirmed' },
    24,
    now,
  );
  assert.equal(result.cancel, false);
  assert.equal(result.reschedule, false);
  assert.match(result.reason, /24 hours/);
});

test('a visit that already started cannot change', () => {
  const result = canClientChange(
    { appointmentDate: '2026-01-09', appointmentTime: '10:00', status: 'confirmed' },
    24,
    now,
  );
  assert.equal(result.cancel, false);
  assert.equal(result.reschedule, false);
});

test('a cancelled visit cannot change again', () => {
  const result = canClientChange(
    { appointmentDate: '2026-02-01', appointmentTime: '10:00', status: 'cancelled' },
    24,
    now,
  );
  assert.equal(result.cancel, false);
  assert.equal(result.reschedule, false);
});

test('outside the window a held payment is refunded in full', () => {
  const result = refundDecision({
    paymentStatus: 'paid',
    amountPaidCents: 9500,
    hoursUntilStart: 48,
    windowHours: 24,
  });
  assert.equal(result.refund, true);
  assert.equal(result.amountCents, 9500);
});

test('inside the window no refund is promised automatically', () => {
  const result = refundDecision({
    paymentStatus: 'paid',
    amountPaidCents: 9500,
    hoursUntilStart: 3,
    windowHours: 24,
  });
  assert.equal(result.refund, false);
  assert.equal(result.amountCents, 0);
  assert.match(result.reason, /inside 24 hours/);
});

test('a deposit is refunded up to the amount held', () => {
  const result = refundDecision({
    paymentStatus: 'deposit_paid',
    amountPaidCents: 2500,
    hoursUntilStart: 72,
    windowHours: 24,
  });
  assert.equal(result.refund, true);
  assert.equal(result.amountCents, 2500);
});

test('nothing held means nothing to refund', () => {
  const result = refundDecision({
    paymentStatus: 'pending',
    amountPaidCents: 0,
    hoursUntilStart: 72,
    windowHours: 24,
  });
  assert.equal(result.refund, false);
  assert.equal(result.amountCents, 0);
});

test('money already sent back is not counted twice', () => {
  const result = refundDecision({
    paymentStatus: 'partially_refunded',
    amountPaidCents: 9500,
    refundedCents: 4500,
    hoursUntilStart: 72,
    windowHours: 24,
  });
  assert.equal(result.refund, true);
  assert.equal(result.amountCents, 5000);
});
