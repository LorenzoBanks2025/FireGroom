import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminCredentials, users } from '../db/schema.ts';

const globalForSession = globalThis as typeof globalThis & {
  _firegroomSessionSecret?: Buffer;
};

let warnedMissingSecret = false;

function getSessionSecret(): Buffer {
  const envSecret = process.env['SESSION_SECRET'];
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (process.env.NODE_ENV === 'production' && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      'SESSION_SECRET is not set. Admin sessions will end on restart and will not work across multiple instances.',
    );
  }
  if (!globalForSession._firegroomSessionSecret) {
    globalForSession._firegroomSessionSecret = crypto.randomBytes(32);
  }
  return globalForSession._firegroomSessionSecret;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signAdminSessionToken(email: string, sessionVersion = 0): string {
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12h
  const payload = Buffer.from(
    JSON.stringify({ email, role: 'admin', exp, v: sessionVersion }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `fg_admin.${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string,
): { email: string; uid: string; version: number } | null {
  if (!token.startsWith('fg_admin.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const payload = parts[1];
  const sig = parts[2];
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      role: string;
      exp: number;
      v?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp || parsed.role !== 'admin') {
      return null;
    }
    return {
      email: parsed.email,
      uid: `admin:${parsed.email}`,
      version: Number(parsed.v ?? 0),
    };
  } catch {
    return null;
  }
}

export interface VerifiedAdmin {
  uid: string;
  email: string;
}

/**
 * Only the server-signed session token from /admin is accepted. The studio
 * owns its own sign-in, so no outside identity provider is involved.
 */
export async function verifyAdminRequest(req: Request): Promise<VerifiedAdmin | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const session = verifyAdminSessionToken(token);
  if (!session) return null;

  // A password reset raises the stored version, so every token handed out
  // before the reset stops working.
  try {
    const cred = await getAdminCredentialByEmail(session.email);
    if (cred && (cred.sessionVersion ?? 0) !== session.version) return null;
  } catch {
    return null;
  }

  return { uid: session.uid, email: session.email };
}

export async function isAdminSetupClaimed(): Promise<{
  envConfigured: boolean;
  claimed: boolean;
  claimedEmail: string | null;
}> {
  const rows = await db.select().from(adminCredentials).limit(1);
  if (rows.length > 0) {
    return { envConfigured: false, claimed: true, claimedEmail: rows[0].email };
  }
  const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
  if (envPasscode && !envPasscode.startsWith('MY_')) {
    return { envConfigured: true, claimed: true, claimedEmail: null };
  }
  return { envConfigured: false, claimed: false, claimedEmail: null };
}

export async function ensureAdminUserRecord(uid: string, email: string) {
  await db
    .insert(users)
    .values({ uid, email, role: 'admin' })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email },
    });
}

export async function getAdminCredentialByEmail(email: string) {
  const rows = await db
    .select()
    .from(adminCredentials)
    .where(eq(adminCredentials.email, email.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}
