import crypto from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminPasswordResets } from '../db/schema.ts';

const TOKEN_TTL_MINUTES = 60;

let tableReady: Promise<void> | null = null;

/**
 * Creates the reset table when the schema push has not run yet.
 * Safe to call on every request; the work happens once per process.
 */
export function ensureResetTable(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      await db.execute(
        sql.raw(`CREATE TABLE IF NOT EXISTS admin_password_resets (
          id serial PRIMARY KEY,
          email text NOT NULL,
          token_hash text NOT NULL UNIQUE,
          expires_at timestamp NOT NULL,
          used_at timestamp,
          created_at timestamp NOT NULL DEFAULT now()
        )`),
      );
      await db.execute(
        sql.raw(
          'CREATE INDEX IF NOT EXISTS admin_password_resets_email_idx ON admin_password_resets (email)',
        ),
      );
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  return tableReady;
}

export function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Stores a fresh single-use token and returns the raw value for the email link. */
export async function issueResetToken(email: string): Promise<string> {
  await ensureResetTable();
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000);

  // Older unused tokens for this address stop working.
  await db
    .update(adminPasswordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(adminPasswordResets.email, email), isNull(adminPasswordResets.usedAt)));

  await db.insert(adminPasswordResets).values({
    email,
    tokenHash: hashResetToken(token),
    expiresAt,
  });

  return token;
}

/** Marks a matching, unexpired token as used. Returns false when it is invalid. */
export async function consumeResetToken(email: string, token: string): Promise<boolean> {
  await ensureResetTable();
  const rows = await db
    .select()
    .from(adminPasswordResets)
    .where(
      and(
        eq(adminPasswordResets.email, email),
        eq(adminPasswordResets.tokenHash, hashResetToken(token)),
        isNull(adminPasswordResets.usedAt),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return false;
  if (row.expiresAt.getTime() < Date.now()) return false;

  await db
    .update(adminPasswordResets)
    .set({ usedAt: new Date() })
    .where(eq(adminPasswordResets.id, row.id));

  return true;
}
