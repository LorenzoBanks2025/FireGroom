import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';
import { createPool } from '../db/index.ts';

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

/**
 * Every table in the order a restore needs: parents first, children after.
 * Keep this list in step with src/db/schema.ts.
 */
export const BACKUP_TABLES = [
  'site_settings',
  'services',
  'cms_pages',
  'blog_posts',
  'users',
  'admin_credentials',
  'admin_password_resets',
  'clients',
  'dogs',
  'bookings',
  'notification_logs',
  'app_secrets',
  'uploaded_files',
  'error_logs',
] as const;

const TABLES_WITH_ID = new Set([
  'site_settings',
  'services',
  'cms_pages',
  'blog_posts',
  'users',
  'admin_credentials',
  'admin_password_resets',
  'clients',
  'dogs',
  'bookings',
  'notification_logs',
  'error_logs',
]);

export interface BackupPayload {
  app: 'firegroom';
  version: 1;
  createdAt: string;
  tables: Record<string, Array<Record<string, unknown>>>;
}

export function backupFileName(now = new Date()): string {
  const stamp = now.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
  return `firegroom-backup-${stamp}.json.gz`;
}

/** A full copy of the studio data, gzipped JSON. */
export async function buildBackup(): Promise<Buffer> {
  const pool = createPool();
  const tables: BackupPayload['tables'] = {};

  for (const table of BACKUP_TABLES) {
    const result = await pool.query<Record<string, unknown>>(`SELECT * FROM "${table}"`);
    tables[table] = result.rows;
  }

  const payload: BackupPayload = {
    app: 'firegroom',
    version: 1,
    createdAt: new Date().toISOString(),
    tables,
  };
  return gzipAsync(Buffer.from(JSON.stringify(payload), 'utf8'));
}

export interface RestoreResult {
  createdAt: string;
  rows: Record<string, number>;
}

/**
 * Replaces the studio data with the content of one backup file.
 * jsonb_populate_record lets Postgres convert every column from JSON text,
 * so jsonb, timestamp and integer columns all land correctly.
 */
export async function restoreBackup(file: Buffer): Promise<RestoreResult> {
  const payload = JSON.parse((await gunzipAsync(file)).toString('utf8')) as BackupPayload;
  if (payload.app !== 'firegroom' || !payload.tables) {
    throw new Error('This file is not a FireGroom backup.');
  }

  const pool = createPool();
  const client = await pool.connect();
  const rows: Record<string, number> = {};

  try {
    await client.query('BEGIN');
    await client.query(
      `TRUNCATE ${BACKUP_TABLES.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );

    for (const table of BACKUP_TABLES) {
      const tableRows = payload.tables[table] ?? [];
      for (const row of tableRows) {
        await client.query(
          `INSERT INTO "${table}" SELECT * FROM jsonb_populate_record(null::"${table}", $1::jsonb)`,
          [JSON.stringify(row)],
        );
      }
      rows[table] = tableRows.length;
    }

    for (const table of BACKUP_TABLES) {
      if (!TABLES_WITH_ID.has(table)) continue;
      await client.query(
        `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM "${table}"), 0), 1))`,
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  return { createdAt: payload.createdAt, rows };
}

/** Cheap fingerprint for logs. Never log the data itself. */
export function backupDigest(file: Buffer): string {
  return crypto.createHash('sha256').update(file).digest('hex').slice(0, 12);
}
