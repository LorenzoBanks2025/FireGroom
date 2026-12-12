import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALERT_THROTTLE_MS,
  alertInCooldown,
  claimAlertSlot,
  DEFAULT_ALERT_CONFIG,
  normalizeAlertConfig,
  resetAlertThrottle,
  shouldAlert,
  spikeDetected,
} from './alerts.ts';

test('a missing config turns every alert off', () => {
  const config = normalizeAlertConfig(undefined);
  assert.equal(config.enabled, false);
  assert.equal(config.email, '');
  assert.equal(shouldAlert(config, 'onPaymentFailure'), false);
});

test('an enabled config with an address allows the alert', () => {
  const config = normalizeAlertConfig({ ...DEFAULT_ALERT_CONFIG, enabled: true, email: ' owner@studio.com ' });
  assert.equal(config.email, 'owner@studio.com');
  assert.equal(shouldAlert(config, 'onPaymentFailure'), true);
  assert.equal(shouldAlert(config, 'onErrorSpike'), true);
});

test('a switched-off alert stays quiet even with an address', () => {
  const config = normalizeAlertConfig({ ...DEFAULT_ALERT_CONFIG, enabled: true, onWebhookFailure: false });
  assert.equal(shouldAlert(config, 'onWebhookFailure'), false);
});

test('a bad threshold falls back to the default', () => {
  assert.equal(normalizeAlertConfig({ errorThresholdPerHour: 0 }).errorThresholdPerHour, DEFAULT_ALERT_CONFIG.errorThresholdPerHour);
  assert.equal(normalizeAlertConfig({ errorThresholdPerHour: Number.NaN }).errorThresholdPerHour, DEFAULT_ALERT_CONFIG.errorThresholdPerHour);
  assert.equal(normalizeAlertConfig({ errorThresholdPerHour: 12 }).errorThresholdPerHour, 12);
});

test('the error spike compares the count with the limit', () => {
  const config = normalizeAlertConfig({ errorThresholdPerHour: 10 });
  assert.equal(spikeDetected(9, config), false);
  assert.equal(spikeDetected(10, config), true);
  assert.equal(spikeDetected(40, config), true);
});

test('the same problem alerts once per throttle window', () => {
  resetAlertThrottle();
  const start = 1_000_000;
  assert.equal(claimAlertSlot('payment', start), true);
  assert.equal(alertInCooldown('payment', start), true);
  assert.equal(claimAlertSlot('payment', start + 60_000), false);
  assert.equal(claimAlertSlot('payment', start + ALERT_THROTTLE_MS - 1), false);
  assert.equal(claimAlertSlot('payment', start + ALERT_THROTTLE_MS), true);
});

test('a different key is not blocked by another', () => {
  resetAlertThrottle();
  const now = 2_000_000;
  assert.equal(claimAlertSlot('payment', now), true);
  assert.equal(claimAlertSlot('webhook', now), true);
  assert.equal(alertInCooldown('webhook', now), true);
  resetAlertThrottle();
  assert.equal(alertInCooldown('webhook', now), false);
});
