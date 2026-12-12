import crypto from 'node:crypto';

/**
 * Time-based one-time passwords (RFC 6238), the codes that Google
 * Authenticator, 1Password and Authy show. No dependency needed.
 */
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

/** Random base32 secret. 20 bytes is what most authenticator apps expect. */
export function generateTotpSecret(bytes = 20): string {
  return base32Encode(crypto.randomBytes(bytes));
}

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new Error('Invalid base32 character in secret.');
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** The code for one moment in time. Exported so tests can check the vectors. */
export function totpCodeAt(secret: string, unixSeconds: number): string {
  const counter = Math.floor(unixSeconds / TOTP_STEP_SECONDS);
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  message.writeUInt32BE(counter % 2 ** 32, 4);

  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(message).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

/**
 * Checks a typed code. One step either side is allowed, so a slow phone
 * clock or a code typed at the last second still works.
 */
export function verifyTotpCode(
  secret: string,
  code: string,
  options: { window?: number; now?: number } = {},
): boolean {
  const digits = (code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(digits) || !secret) return false;
  const window = options.window ?? 1;
  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);

  let match = false;
  for (let offset = -window; offset <= window; offset += 1) {
    let expected: string;
    try {
      expected = totpCodeAt(secret, nowSeconds + offset * TOTP_STEP_SECONDS);
    } catch {
      return false;
    }
    if (
      expected.length === digits.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(digits))
    ) {
      match = true;
    }
  }
  return match;
}

/** The otpauth:// link that an authenticator app can read from a QR code. */
export function totpAuthUrl(secret: string, account: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Splits a secret into groups of four so it is easy to type by hand. */
export function formatTotpSecret(secret: string): string {
  return (secret.match(/.{1,4}/g) ?? [secret]).join(' ');
}
