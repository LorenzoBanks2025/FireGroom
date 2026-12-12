import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { buildLicenceToken, DEFAULT_PUBLIC_KEY, verifyLicenceKey } from './licence-verify.ts';
import {
  DEFAULT_LICENCE_CONFIG,
  daysLeft,
  isExpired,
  licenceBanner,
  licenceNeedsAttention,
  licenceStatusLabel,
  readLicenceConfig,
} from './licence-rules.ts';

/** A throwaway keypair for the test, so the seller's key stays private. */
function testKeys() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  return {
    publicPem: pem,
    sign: (data: Buffer) => cryptoSign(null, data, privateKey),
    publicKey,
  };
}

function payload(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    v: 1,
    licensee: 'Calm Coat Studio',
    plan: 'studio',
    issued: '2026-01-01',
    expires: null,
    ...overrides,
  } as { v: 1; licensee: string; plan: string; issued: string; expires: string | null };
}

test('a key signed with the seller key is valid', () => {
  const keys = testKeys();
  process.env.LICENCE_PUBLIC_KEY = keys.publicPem;
  const token = buildLicenceToken(payload(), keys.sign);
  const check = verifyLicenceKey(token);
  assert.equal(check.status, 'valid');
  assert.equal(check.licensee, 'Calm Coat Studio');
  assert.equal(check.plan, 'studio');
  assert.equal(check.expiresAt, null);
  delete process.env.LICENCE_PUBLIC_KEY;
});

test('a changed payload fails the signature', () => {
  const keys = testKeys();
  process.env.LICENCE_PUBLIC_KEY = keys.publicPem;
  const token = buildLicenceToken(payload(), keys.sign);
  const [prefix, , signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify(payload({ licensee: 'Other Studio' })), 'utf8')
    .toString('base64url');
  const check = verifyLicenceKey(`${prefix}.${forged}.${signature}`);
  assert.equal(check.status, 'invalid');
  assert.match(check.reason, /signature does not match/i);
  delete process.env.LICENCE_PUBLIC_KEY;
});

test('a key signed by another key fails', () => {
  const seller = testKeys();
  const other = testKeys();
  process.env.LICENCE_PUBLIC_KEY = seller.publicPem;
  const token = buildLicenceToken(payload(), other.sign);
  assert.equal(verifyLicenceKey(token).status, 'invalid');
  delete process.env.LICENCE_PUBLIC_KEY;
});

test('an end date in the past reports expired', () => {
  const keys = testKeys();
  process.env.LICENCE_PUBLIC_KEY = keys.publicPem;
  const token = buildLicenceToken(payload({ expires: '2020-01-01' }), keys.sign);
  const check = verifyLicenceKey(token);
  assert.equal(check.status, 'expired');
  assert.match(check.reason, /ran out/i);
  delete process.env.LICENCE_PUBLIC_KEY;
});

test('a busy string and an empty key are refused', () => {
  assert.equal(verifyLicenceKey('not a key').status, 'invalid');
  assert.equal(verifyLicenceKey('FG1.abc').status, 'invalid');
  assert.equal(verifyLicenceKey('').status, 'unlicensed');
});

test('the vendor public key in the code is a real key', () => {
  assert.doesNotThrow(() => createPublicKey(DEFAULT_PUBLIC_KEY));
});

test('an empty or older settings value reads as a safe default', () => {
  assert.deepEqual(readLicenceConfig(null), DEFAULT_LICENCE_CONFIG);
  const config = readLicenceConfig({ key: ' FG1.x.y ', status: 'valid', plan: 'studio' });
  assert.equal(config.key, 'FG1.x.y');
  assert.equal(config.plan, 'studio');
  assert.equal(config.licensee, '');
});

test('the banner speaks plainly and never blocks the studio', () => {
  assert.equal(licenceBanner({ ...DEFAULT_LICENCE_CONFIG, status: 'valid' }), '');
  assert.match(licenceBanner(DEFAULT_LICENCE_CONFIG), /studio works as normal/i);
  assert.match(licenceBanner({ ...DEFAULT_LICENCE_CONFIG, status: 'invalid' }), /does not match/i);
  assert.equal(licenceNeedsAttention(DEFAULT_LICENCE_CONFIG), true);
  assert.equal(licenceStatusLabel('expired'), 'Expired');
});

test('end dates and days left use whole days', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  assert.equal(isExpired('2026-06-01T00:00:00Z', now), true);
  assert.equal(isExpired('2026-07-01T00:00:00Z', now), false);
  assert.equal(isExpired('not a date', now), false);
  assert.equal(daysLeft('2026-06-11T12:00:00Z', now), 10);
});
