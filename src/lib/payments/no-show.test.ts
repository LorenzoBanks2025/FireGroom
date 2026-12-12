import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLateCancel,
  noShowFeeCents,
  readNoShowConfig,
} from './no-show.ts';

const BASE = {
  enabled: true,
  feeMode: 'charge_percent' as const,
  feePercent: 50,
  lateCancelKeepsDeposit: true,
  policyNote: '',
};

test('a switched-off no-show rule takes nothing', () => {
  const decision = noShowFeeCents({
    config: { ...BASE, enabled: false },
    totalCents: 8000,
    amountPaidCents: 4000,
    amountAuthorizedCents: 0,
  });
  assert.equal(decision.action, 'none');
  assert.equal(decision.feeCents, 0);
  assert.equal(decision.dueCents, 0);
});

test('keep_deposit keeps what the client already paid', () => {
  const decision = noShowFeeCents({
    config: { ...BASE, feeMode: 'keep_deposit' },
    totalCents: 8000,
    amountPaidCents: 4000,
    amountAuthorizedCents: 0,
    depositCents: 4000,
  });
  assert.equal(decision.action, 'keep');
  assert.equal(decision.feeCents, 4000);
  assert.equal(decision.coveredCents, 4000);
  assert.equal(decision.dueCents, 0);
});

test('keep_deposit with no deposit paid takes nothing', () => {
  const decision = noShowFeeCents({
    config: { ...BASE, feeMode: 'keep_deposit' },
    totalCents: 8000,
    amountPaidCents: 0,
    amountAuthorizedCents: 0,
  });
  assert.equal(decision.action, 'none');
  assert.equal(decision.feeCents, 0);
});

test('charge_hold takes the whole hold off the card', () => {
  const decision = noShowFeeCents({
    config: { ...BASE, feeMode: 'charge_hold' },
    totalCents: 8000,
    amountPaidCents: 0,
    amountAuthorizedCents: 8000,
  });
  assert.equal(decision.action, 'capture_hold');
  assert.equal(decision.feeCents, 8000);
  assert.equal(decision.coveredCents, 8000);
  assert.equal(decision.dueCents, 0);
});

test('charge_percent takes the share from the hold and leaves the rest', () => {
  const decision = noShowFeeCents({
    config: BASE,
    totalCents: 8000,
    amountPaidCents: 0,
    amountAuthorizedCents: 8000,
  });
  assert.equal(decision.action, 'capture_hold');
  assert.equal(decision.feeCents, 4000);
  assert.equal(decision.coveredCents, 4000);
  assert.equal(decision.dueCents, 0);
});

test('charge_percent counts a deposit first, then the hold', () => {
  const decision = noShowFeeCents({
    config: { ...BASE, feePercent: 75 },
    totalCents: 8000,
    amountPaidCents: 2000,
    amountAuthorizedCents: 6000,
  });
  assert.equal(decision.action, 'capture_hold');
  assert.equal(decision.feeCents, 6000);
  assert.equal(decision.coveredCents, 6000);
  assert.equal(decision.dueCents, 0);
});

test('charge_percent with no money held asks the studio to collect', () => {
  const decision = noShowFeeCents({
    config: BASE,
    totalCents: 8000,
    amountPaidCents: 0,
    amountAuthorizedCents: 0,
  });
  assert.equal(decision.action, 'collect');
  assert.equal(decision.feeCents, 4000);
  assert.equal(decision.dueCents, 4000);
});

test('a fee never goes above the visit total or below zero', () => {
  const over = noShowFeeCents({
    config: { ...BASE, feePercent: 400 },
    totalCents: 5000,
    amountPaidCents: 0,
    amountAuthorizedCents: 0,
  });
  assert.equal(over.feeCents, 5000);

  const under = noShowFeeCents({
    config: { ...BASE, feePercent: -20 },
    totalCents: 5000,
    amountPaidCents: 0,
    amountAuthorizedCents: 0,
  });
  assert.equal(under.feeCents, 0);
  assert.equal(under.action, 'none');
});

test('a partial deposit covers a small fee without a hold', () => {
  const decision = noShowFeeCents({
    config: { ...BASE, feePercent: 25 },
    totalCents: 8000,
    amountPaidCents: 3000,
    amountAuthorizedCents: 0,
  });
  assert.equal(decision.action, 'keep');
  assert.equal(decision.feeCents, 2000);
  assert.equal(decision.dueCents, 0);
});

test('empty saved settings fall back to safe defaults', () => {
  const config = readNoShowConfig({});
  assert.equal(config.enabled, false);
  assert.equal(config.feeMode, 'keep_deposit');
  assert.equal(config.feePercent, 50);
  assert.equal(config.lateCancelKeepsDeposit, true);
});

test('the late-cancel window uses the studio clock', () => {
  const now = { date: '2026-05-04', minutes: 9 * 60 };
  assert.equal(
    isLateCancel({
      appointmentDate: '2026-05-04',
      appointmentTime: '12:00',
      cancellationWindowHours: 24,
      now,
    }),
    true,
  );
  assert.equal(
    isLateCancel({
      appointmentDate: '2026-05-06',
      appointmentTime: '12:00',
      cancellationWindowHours: 24,
      now,
    }),
    false,
  );
  // A visit that already began is not a late cancel.
  assert.equal(
    isLateCancel({
      appointmentDate: '2026-05-03',
      appointmentTime: '12:00',
      cancellationWindowHours: 24,
      now,
    }),
    false,
  );
});
