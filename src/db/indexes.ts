import { sql } from 'drizzle-orm';
import { db } from './index.ts';

/**
 * Indexes for the read paths that run on every page view.
 * CREATE INDEX IF NOT EXISTS keeps this safe to run on every cold start.
 */
const INDEX_STATEMENTS = [
  'CREATE INDEX IF NOT EXISTS bookings_date_status_idx ON bookings (appointment_date, status)',
  'CREATE INDEX IF NOT EXISTS bookings_client_id_idx ON bookings (client_id)',
  'CREATE INDEX IF NOT EXISTS services_active_sort_idx ON services (active, sort_order)',
  'CREATE INDEX IF NOT EXISTS blog_posts_published_idx ON blog_posts (published, published_at DESC)',
  'CREATE INDEX IF NOT EXISTS dogs_client_id_idx ON dogs (client_id)',
  'CREATE INDEX IF NOT EXISTS notification_logs_booking_idx ON notification_logs (booking_id)',
  'CREATE INDEX IF NOT EXISTS notification_logs_created_idx ON notification_logs (created_at DESC)',
];

/**
 * Small forward-only schema steps for installs that already hold data.
 */
const SCHEMA_STATEMENTS = [
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS admin_branding jsonb NOT NULL DEFAULT '{}'::jsonb",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS email_confirmation_sent boolean NOT NULL DEFAULT false',
  "CREATE TABLE IF NOT EXISTS app_secrets (name text PRIMARY KEY, ciphertext text NOT NULL, updated_at timestamp NOT NULL DEFAULT now())",
];

let indexPromise: Promise<void> | null = null;

async function createIndexes(): Promise<void> {
  for (const statement of SCHEMA_STATEMENTS) {
    try {
      await db.execute(sql.raw(statement));
    } catch (error) {
      console.error('Schema step skipped:', statement, error);
    }
  }
  for (const statement of INDEX_STATEMENTS) {
    try {
      await db.execute(sql.raw(statement));
    } catch (error) {
      console.error('Index creation skipped:', statement, error);
    }
  }
}

export function ensureIndexes(): Promise<void> {
  if (!indexPromise) {
    indexPromise = createIndexes();
  }
  return indexPromise;
}
