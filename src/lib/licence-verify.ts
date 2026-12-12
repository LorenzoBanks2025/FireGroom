import { createPublicKey, verify } from 'node:crypto';
import type { LicenceConfig } from './types.ts';

/**
 * The signature part of the licence check.
 *
 * A licence key looks like this:
 *
 *   FG1.<base64url payload>.<base64url signature>
 *
 * The payload is JSON: { v: 1, licensee, plan, issued, expires }.
 * The seller signs those exact bytes with an Ed25519 private key. Every install
 * carries the matching public key, so a key can be checked with no internet
 * and no licence server.
 */
const TOKEN_PREFIX = 'FG1';

/**
 * The seller's public key. Set LICENCE_PUBLIC_KEY in the environment to use a
 * newer key; the constant below keeps old keys working.
 */
export const DEFAULT_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAJ4sDEFkmEMzDlzE2jMMpEjiIkPtKsNhANAJEOPo3Nds=
-----END PUBLIC KEY-----`;

interface LicencePayload {
  v: number;
  licensee: string;
  plan: string;
  issued: string;
  expires: string | null;
}

export interface LicenceCheck {
  status: LicenceConfig['status'];
  licensee: string;
  plan: string;
  expiresAt: string | null;
  /** Plain sentence for the admin panel when the key does not pass. */
  reason: string;
}

function publicKeyPem(): string {
  const fromEnv = (process.env.LICENCE_PUBLIC_KEY ?? '').trim();
  return fromEnv || DEFAULT_PUBLIC_KEY;
}

function decodeSegment(segment: string): Buffer {
  return Buffer.from(segment, 'base64url');
}

function isPayload(value: unknown): value is LicencePayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as Record<string, unknown>;
  return (
    payload['v'] === 1 &&
    typeof payload['licensee'] === 'string' &&
    typeof payload['plan'] === 'string' &&
    typeof payload['issued'] === 'string' &&
    (payload['expires'] === null || typeof payload['expires'] === 'string')
  );
}

/**
 * Checks one key. It never throws: a broken key is reported as invalid, so a
 * bad paste can never stop the studio from working.
 */
export function verifyLicenceKey(key: string, now: Date = new Date()): LicenceCheck {
  const clean = key.trim();
  const failed = (reason: string, status: LicenceConfig['status'] = 'invalid'): LicenceCheck => ({
    status,
    licensee: '',
    plan: '',
    expiresAt: null,
    reason,
  });

  if (!clean) return failed('No key was given.', 'unlicensed');

  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    return failed('This is not a FireGroom licence key. It should start with FG1.');
  }

  const [, payloadSegment, signatureSegment] = parts;
  let payload: unknown;
  try {
    payload = JSON.parse(decodeSegment(payloadSegment).toString('utf8'));
  } catch {
    return failed('The key is damaged. Ask for a new one.');
  }
  if (!isPayload(payload)) return failed('The key is missing a name, a plan or a date.');

  let ok = false;
  try {
    const publicKey = createPublicKey(publicKeyPem());
    ok = verify(
      null,
      Buffer.from(payloadSegment, 'utf8'),
      publicKey,
      decodeSegment(signatureSegment),
    );
  } catch {
    return failed('The signing key on this install could not be read.');
  }
  if (!ok) return failed('The signature does not match. The key was changed or belongs to another product.');

  if (payload.expires) {
    const end = new Date(payload.expires);
    if (Number.isNaN(end.getTime())) return failed('The end date in the key is not a real date.');
    if (end.getTime() < now.getTime()) {
      return {
        status: 'expired',
        licensee: payload.licensee,
        plan: payload.plan,
        expiresAt: payload.expires,
        reason: `This key ran out on ${payload.expires.slice(0, 10)}.`,
      };
    }
  }

  return {
    status: 'valid',
    licensee: payload.licensee,
    plan: payload.plan,
    expiresAt: payload.expires,
    reason: '',
  };
}

/** The payload of a key that already passed the check, for the seller's tools. */
export function readLicencePayload(key: string): LicencePayload | null {
  const parts = key.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const value = JSON.parse(decodeSegment(parts[1]).toString('utf8'));
    return isPayload(value) ? value : null;
  } catch {
    return null;
  }
}

/** Makes the text the seller signs. Used by the key maker script and tests. */
export function buildLicenceToken(
  payload: LicencePayload,
  sign: (data: Buffer) => Buffer,
): string {
  const payloadSegment = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = sign(Buffer.from(payloadSegment, 'utf8'));
  return `${TOKEN_PREFIX}.${payloadSegment}.${signature.toString('base64url')}`;
}
