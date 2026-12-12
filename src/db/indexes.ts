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
  'CREATE INDEX IF NOT EXISTS error_logs_created_idx ON error_logs (created_at DESC)',
  'CREATE INDEX IF NOT EXISTS bookings_manage_token_idx ON bookings (manage_token)',
  'CREATE INDEX IF NOT EXISTS payment_events_code_idx ON payment_events (booking_code)',
  'CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON admin_audit_logs (created_at DESC)',
];

/**
 * Small forward-only schema steps for installs that already hold data.
 */
const SCHEMA_STATEMENTS = [
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS admin_branding jsonb NOT NULL DEFAULT '{}'::jsonb",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS email_confirmation_sent boolean NOT NULL DEFAULT false',
  "CREATE TABLE IF NOT EXISTS app_secrets (name text PRIMARY KEY, ciphertext text NOT NULL, updated_at timestamp NOT NULL DEFAULT now())",
  "CREATE TABLE IF NOT EXISTS uploaded_files (name text PRIMARY KEY, content_type text NOT NULL, byte_size integer NOT NULL, data text NOT NULL, created_at timestamp NOT NULL DEFAULT now())",
  "CREATE TABLE IF NOT EXISTS error_logs (id serial PRIMARY KEY, level text NOT NULL DEFAULT 'error', message text NOT NULL, stack text NOT NULL DEFAULT '', route text NOT NULL DEFAULT '', method text NOT NULL DEFAULT '', digest text NOT NULL DEFAULT '', created_at timestamp NOT NULL DEFAULT now())",
  'ALTER TABLE admin_credentials ADD COLUMN IF NOT EXISTS totp_secret text',
  'ALTER TABLE admin_credentials ADD COLUMN IF NOT EXISTS totp_enabled_at timestamp',
  'ALTER TABLE admin_credentials ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0',
  // Older installs shipped sample analytics IDs. Turn them off once.
  "UPDATE site_settings SET analytics_config = jsonb_set(jsonb_set(analytics_config, '{gaEnabled}', 'false'), '{fbPixelEnabled}', 'false') WHERE analytics_config->>'gaMeasurementId' = 'G-FIREGROOM01' OR analytics_config->>'fbPixelId' = '984512039481'",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount_paid_cents integer NOT NULL DEFAULT 0',
  "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_reference text NOT NULL DEFAULT ''",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount_authorized_cents integer NOT NULL DEFAULT 0',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS authorized_at timestamp',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refunded_cents integer NOT NULL DEFAULT 0',
  "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refund_reference text NOT NULL DEFAULT ''",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS refunded_at timestamp',
  "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_reason text NOT NULL DEFAULT ''",
  "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_by text NOT NULL DEFAULT ''",
  "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS manage_token text NOT NULL DEFAULT ''",
  "CREATE TABLE IF NOT EXISTS payment_events (id serial PRIMARY KEY, provider text NOT NULL, event_id text NOT NULL UNIQUE, type text NOT NULL DEFAULT '', booking_code text NOT NULL DEFAULT '', status text NOT NULL DEFAULT '', amount_cents integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now())",
  "CREATE TABLE IF NOT EXISTS admin_audit_logs (id serial PRIMARY KEY, actor text NOT NULL, action text NOT NULL, target text NOT NULL DEFAULT '', detail jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamp NOT NULL DEFAULT now())",
  'CREATE TABLE IF NOT EXISTS admin_recovery_codes (id serial PRIMARY KEY, credential_id integer NOT NULL REFERENCES admin_credentials(id) ON DELETE CASCADE, code_hash text NOT NULL UNIQUE, used_at timestamp, created_at timestamp NOT NULL DEFAULT now())',
  // Installs from before the payment timing setting take money at booking.
  "UPDATE site_settings SET payment_config = jsonb_set(payment_config, '{paymentTiming}', '\"pay_now\"'::jsonb) WHERE payment_config->>'paymentTiming' IS NULL",
  // Older bookings get a private link key now, so a client can manage the visit.
  "UPDATE bookings SET manage_token = md5(id::text || booking_code || random()::text) WHERE manage_token = ''",
  // Past payments already settled for the full total.
  "UPDATE bookings SET amount_paid_cents = total_cents WHERE amount_paid_cents = 0 AND payment_status = 'paid'",
  // Calendar sync changed from account fields to a private feed link.
  "UPDATE site_settings SET calendar_sync_config = jsonb_build_object('feedToken', COALESCE(calendar_sync_config->>'feedToken', ''), 'includeClientNotes', COALESCE((calendar_sync_config->>'includeClientNotes')::boolean, false)) WHERE calendar_sync_config ? 'googleEnabled'",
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
