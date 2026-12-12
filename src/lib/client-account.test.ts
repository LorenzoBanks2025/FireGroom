import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOGIN_TOKEN_PATTERN,
  SESSION_DAYS,
  cleanEmail,
  hashToken,
  isLoginTokenShape,
  loginTokenExpiry,
  newLoginToken,
  normalizeClientAccountConfig,
  sessionExpiry,
  sessionIsUsable,
  tokenIsUsable,
} from './client-account.ts';

const HOUR = 60 * 60_000;

test('a new sign-in key is 64 hex characters and never repeats', () => {
  const first = newLoginToken();
  const second = newLoginToken();
  assert.match(first, LOGIN_TOKEN_PATTERN);
  assert.equal(first.length, 64);
  assert.notEqual(first, second);
});

test('a key shape check rejects text a person could type', () => {
  assert.equal(isLoginTokenShape(newLoginToken()), true);
  assert.equal(isLoginTokenShape('short'), false);
  assert.equal(isLoginTokenShape('z'.repeat(64)), false);
  assert.equal(isLoginTokenShape(''), false);
});

test('the same key always hashes the same way, and never in clear text', () => {
  const token = newLoginToken();
  assert.equal(hashToken(token), hashToken(token));
  assert.equal(hashToken(token).length, 64);
  assert.notEqual(hashToken(token), token);
  assert.notEqual(hashToken(token), hashToken(newLoginToken()));
});

test('a link works once and then not at all', () => {
  const now = new Date('2026-05-01T10:00:00Z');
  const row = { usedAt: null, expiresAt: loginTokenExpiry(30, now) };
  assert.equal(tokenIsUsable(row, now), true);
  assert.equal(tokenIsUsable({ ...row, usedAt: now }, now), false);
});

test('a link stops working after its minutes', () => {
  const now = new Date('2026-05-01T10:00:00Z');
  const expiry = loginTokenExpiry(30, now);
  assert.equal(expiry.getTime() - now.getTime(), 30 * 60_000);
  assert.equal(tokenIsUsable({ usedAt: null, expiresAt: expiry }, new Date(now.getTime() + HOUR)), false);
});

test('a very short window is raised to five minutes', () => {
  const now = new Date('2026-05-01T10:00:00Z');
  assert.equal(loginTokenExpiry(0, now).getTime() - now.getTime(), 5 * 60_000);
});

test('a session lasts 60 days and then stops', () => {
  const now = new Date('2026-05-01T10:00:00Z');
  const expiry = sessionExpiry(now);
  assert.equal(expiry.getTime() - now.getTime(), SESSION_DAYS * 24 * HOUR);
  assert.equal(sessionIsUsable({ expiresAt: expiry }, now), true);
  assert.equal(sessionIsUsable({ expiresAt: expiry }, expiry), false);
});

test('settings fall back to safe values when a row is empty', () => {
  const config = normalizeClientAccountConfig({});
  assert.deepEqual(config, { enabled: true, linkExpiryMinutes: 30, allowRebook: true });

  const tight = normalizeClientAccountConfig({ enabled: false, linkExpiryMinutes: 1, allowRebook: false });
  assert.equal(tight.enabled, false);
  assert.equal(tight.linkExpiryMinutes, 5);
  assert.equal(tight.allowRebook, false);

  const huge = normalizeClientAccountConfig({ linkExpiryMinutes: 99999 });
  assert.equal(huge.linkExpiryMinutes, 24 * 60);
});

test('an email address is trimmed and lowered for lookup', () => {
  assert.equal(cleanEmail('  Mia@Example.COM '), 'mia@example.com');
});
