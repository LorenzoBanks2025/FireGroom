import crypto from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminRecoveryCodes } from '../db/schema.ts';

/**
 * One-use codes that replace the 6-digit authenticator code when the phone is
 * lost. Only a hash is stored, so a copy of the database cannot sign in.
 */

// No 0/O/1/I, so a code read aloud cannot be mistyped.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

function block(size: number): string {
  const bytes = crypto.randomBytes(size);
  let out = '';
  for (let i = 0; i < size; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

/** Turns any typed form into the stored form: letters and digits, upper case. */
export function normaliseRecoveryCode(value: string): string {
  return (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashCode(value: string): string {
  return crypto.createHash('sha256').update(normaliseRecoveryCode(value)).digest('hex');
}

/** Shows a code as XXXX-XXXX. */
export function formatRecoveryCode(value: string): string {
  const clean = normaliseRecoveryCode(value);
  return clean.length === CODE_LENGTH
    ? `${clean.slice(0, 4)}-${clean.slice(4)}`
    : clean;
}

/**
 * Makes a new set of codes and removes the old set. The plain codes come back
 * once, for the admin to write down.
 */
export async function generateRecoveryCodes(
  credentialId: number,
  count = 8,
): Promise<string[]> {
  await db
    .delete(adminRecoveryCodes)
    .where(eq(adminRecoveryCodes.credentialId, credentialId));

  const codes: string[] = [];
  for (let i = 0; i < Math.min(Math.max(count, 1), 20); i++) {
    codes.push(`${block(4)}-${block(4)}`);
  }

  await db.insert(adminRecoveryCodes).values(
    codes.map((code) => ({
      credentialId,
      codeHash: hashCode(code),
    })),
  );

  return codes;
}

/** Marks one unused code as used. Returns false for a wrong or used code. */
export async function consumeRecoveryCode(
  credentialId: number,
  code: string,
): Promise<boolean> {
  const clean = normaliseRecoveryCode(code);
  if (clean.length !== CODE_LENGTH) return false;

  const [row] = await db
    .select({ id: adminRecoveryCodes.id })
    .from(adminRecoveryCodes)
    .where(
      and(
        eq(adminRecoveryCodes.credentialId, credentialId),
        eq(adminRecoveryCodes.codeHash, hashCode(clean)),
        isNull(adminRecoveryCodes.usedAt),
      ),
    )
    .limit(1);

  if (!row) return false;

  // Update only when it is still unused, so two sign-ins cannot share a code.
  const updated = await db
    .update(adminRecoveryCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(adminRecoveryCodes.id, row.id), isNull(adminRecoveryCodes.usedAt)))
    .returning({ id: adminRecoveryCodes.id });

  return updated.length > 0;
}

/** How many codes are still unused. */
export async function remainingRecoveryCodes(credentialId: number): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(adminRecoveryCodes)
    .where(
      and(
        eq(adminRecoveryCodes.credentialId, credentialId),
        isNull(adminRecoveryCodes.usedAt),
      ),
    );
  return Number(row?.count ?? 0);
}
