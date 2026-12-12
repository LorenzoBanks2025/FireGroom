import assert from 'node:assert/strict';
import test from 'node:test';
import {
  base32Decode,
  base32Encode,
  formatTotpSecret,
  generateTotpSecret,
  totpAuthUrl,
  totpCodeAt,
  verifyTotpCode,
} from './totp.ts';

// RFC 6238 Appendix B, SHA-1, secret "12345678901234567890".
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test('base32 round trip', () => {
  const buffer = Buffer.from('12345678901234567890', 'ascii');
  assert.equal(base32Encode(buffer), RFC_SECRET);
  assert.equal(base32Decode(RFC_SECRET).toString('ascii'), '12345678901234567890');
});

test('codes match the RFC 6238 test vectors (6 digits)', () => {
  assert.equal(totpCodeAt(RFC_SECRET, 59), '287082');
  assert.equal(totpCodeAt(RFC_SECRET, 1111111109), '081804');
  assert.equal(totpCodeAt(RFC_SECRET, 1234567890), '005924');
});

test('verify accepts the current code and the step either side', () => {
  const nowSeconds = 1234567890;
  const now = nowSeconds * 1000;
  const previousStep = totpCodeAt(RFC_SECRET, nowSeconds - 30);
  const nextStep = totpCodeAt(RFC_SECRET, nowSeconds + 30);

  assert.equal(verifyTotpCode(RFC_SECRET, '005924', { now }), true);
  assert.equal(verifyTotpCode(RFC_SECRET, '005 924', { now }), true);
  assert.equal(verifyTotpCode(RFC_SECRET, previousStep, { now }), true);
  assert.equal(verifyTotpCode(RFC_SECRET, nextStep, { now }), true);
  assert.equal(verifyTotpCode(RFC_SECRET, '000000', { now }), false);
  assert.equal(verifyTotpCode(RFC_SECRET, '', { now }), false);
  assert.equal(verifyTotpCode('', '005924', { now }), false);
});

test('verify rejects a code from a different time', () => {
  const now = 1234567890 * 1000;
  // The 1111111109 vector is far from this moment, so it must fail.
  assert.equal(verifyTotpCode(RFC_SECRET, '081804', { now }), false);
});

test('a generated secret is 32 base32 characters and verifies its own code', () => {
  const secret = generateTotpSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  const now = Date.now();
  const code = totpCodeAt(secret, Math.floor(now / 1000));
  assert.equal(verifyTotpCode(secret, code, { now }), true);
});

test('secret formatting and the otpauth link', () => {
  assert.equal(formatTotpSecret('ABCDEFGH'), 'ABCD EFGH');
  const url = totpAuthUrl('ABCDEF23', 'studio@example.com', 'FireGroom');
  assert.match(url, /^otpauth:\/\/totp\/FireGroom%3Astudio%40example\.com\?/);
  assert.match(url, /secret=ABCDEF23/);
  assert.match(url, /period=30/);
});
