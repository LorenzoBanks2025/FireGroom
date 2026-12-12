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
  'CREATE INDEX IF NOT EXISTS bookings_staff_idx ON bookings (staff_id)',
  'CREATE INDEX IF NOT EXISTS time_off_blocks_date_idx ON time_off_blocks (date)',
  'CREATE INDEX IF NOT EXISTS credit_purchases_client_idx ON credit_purchases (client_id)',
  'CREATE INDEX IF NOT EXISTS credit_entries_credit_idx ON credit_entries (credit_id)',
  'CREATE INDEX IF NOT EXISTS client_sessions_hash_idx ON client_sessions (token_hash)',
  'CREATE INDEX IF NOT EXISTS reviews_published_idx ON reviews (published, submitted_at DESC)',
  'CREATE INDEX IF NOT EXISTS waitlist_status_idx ON waitlist_entries (status, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS booking_photos_code_idx ON booking_photos (booking_code)',
  'CREATE INDEX IF NOT EXISTS promo_codes_code_idx ON promo_codes (code)',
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
  // New money, tax, credits, review, alert, portal and licence settings. Empty
  // JSON means "not set yet", so each block below fills in sane defaults once.
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS no_show_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS tax_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS credits_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS reviews_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS alert_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS client_account_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS licence_config jsonb NOT NULL DEFAULT '{}'::jsonb",
  "UPDATE site_settings SET no_show_config = '{\"enabled\":false,\"feeMode\":\"keep_deposit\",\"feePercent\":50,\"lateCancelKeepsDeposit\":true,\"policyNote\":\"\"}'::jsonb WHERE no_show_config = '{}'::jsonb",
  "UPDATE site_settings SET tax_config = '{\"enabled\":false,\"label\":\"Sales tax\",\"ratePercent\":0,\"pricesIncludeTax\":true,\"taxNumber\":\"\"}'::jsonb WHERE tax_config = '{}'::jsonb",
  "UPDATE site_settings SET credits_config = '{\"enabled\":false,\"allowGiftCards\":false,\"expiryMonths\":12}'::jsonb WHERE credits_config = '{}'::jsonb",
  "UPDATE site_settings SET reviews_config = '{\"enabled\":false,\"delayHours\":24,\"askByEmail\":true,\"askBySms\":false,\"autoPublish\":true,\"minRatingToPublish\":4}'::jsonb WHERE reviews_config = '{}'::jsonb",
  "UPDATE site_settings SET alert_config = '{\"enabled\":false,\"email\":\"\",\"onPaymentFailure\":true,\"onWebhookFailure\":true,\"onErrorSpike\":true,\"errorThresholdPerHour\":10,\"dailyDigest\":false}'::jsonb WHERE alert_config = '{}'::jsonb",
  "UPDATE site_settings SET client_account_config = '{\"enabled\":true,\"linkExpiryMinutes\":30,\"allowRebook\":true}'::jsonb WHERE client_account_config = '{}'::jsonb",
  "UPDATE site_settings SET licence_config = '{\"key\":\"\",\"status\":\"unlicensed\",\"checkedAt\":null,\"updateUrl\":\"\"}'::jsonb WHERE licence_config = '{}'::jsonb",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS tax_cents integer NOT NULL DEFAULT 0',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS credit_applied_cents integer NOT NULL DEFAULT 0',
  "CREATE TABLE IF NOT EXISTS staff (id serial PRIMARY KEY, name text NOT NULL, email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', color_hex text NOT NULL DEFAULT '#0f766e', notes text NOT NULL DEFAULT '', commission_percent integer NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true, created_at timestamp NOT NULL DEFAULT now())",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS staff_id integer REFERENCES staff(id) ON DELETE SET NULL',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show boolean NOT NULL DEFAULT false',
  "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS promo_code text NOT NULL DEFAULT ''",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount_cents integer NOT NULL DEFAULT 0',
  'CREATE TABLE IF NOT EXISTS busy_calendars (id serial PRIMARY KEY, label text NOT NULL DEFAULT \'My calendar\', url text NOT NULL, active boolean NOT NULL DEFAULT true, last_fetched_at timestamp, events jsonb NOT NULL DEFAULT \'[]\'::jsonb, last_error text NOT NULL DEFAULT \'\', created_at timestamp NOT NULL DEFAULT now())',
  "CREATE TABLE IF NOT EXISTS promo_codes (id serial PRIMARY KEY, code text NOT NULL UNIQUE, label text NOT NULL DEFAULT '', kind text NOT NULL DEFAULT 'percent', value integer NOT NULL DEFAULT 0, min_total_cents integer NOT NULL DEFAULT 0, starts_at timestamp, ends_at timestamp, max_uses integer NOT NULL DEFAULT 0, uses integer NOT NULL DEFAULT 0, audience text NOT NULL DEFAULT 'all', active boolean NOT NULL DEFAULT true, created_at timestamp NOT NULL DEFAULT now())",
  "CREATE TABLE IF NOT EXISTS booking_photos (id serial PRIMARY KEY, booking_code text NOT NULL, dog_name text NOT NULL DEFAULT '', kind text NOT NULL DEFAULT 'after', url text NOT NULL, note text NOT NULL DEFAULT '', shared boolean NOT NULL DEFAULT false, created_at timestamp NOT NULL DEFAULT now())",
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show_at timestamp',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show_fee_cents integer NOT NULL DEFAULT 0',
  'CREATE TABLE IF NOT EXISTS time_off_blocks (id serial PRIMARY KEY, staff_id integer REFERENCES staff(id) ON DELETE CASCADE, date text NOT NULL, start_time text NOT NULL, end_time text NOT NULL, reason text NOT NULL DEFAULT \'\', created_at timestamp NOT NULL DEFAULT now())',
  "CREATE TABLE IF NOT EXISTS credit_purchases (id serial PRIMARY KEY, code text NOT NULL UNIQUE, kind text NOT NULL DEFAULT 'gift_card', label text NOT NULL DEFAULT '', client_id integer REFERENCES clients(id) ON DELETE SET NULL, buyer_name text NOT NULL DEFAULT '', buyer_email text NOT NULL DEFAULT '', recipient_name text NOT NULL DEFAULT '', recipient_email text NOT NULL DEFAULT '', message text NOT NULL DEFAULT '', amount_cents integer NOT NULL DEFAULT 0, balance_cents integer NOT NULL DEFAULT 0, sessions_total integer NOT NULL DEFAULT 0, sessions_used integer NOT NULL DEFAULT 0, payment_gateway text NOT NULL DEFAULT '', payment_status text NOT NULL DEFAULT 'pending', payment_reference text NOT NULL DEFAULT '', expires_at timestamp, created_at timestamp NOT NULL DEFAULT now())",
  "CREATE TABLE IF NOT EXISTS credit_entries (id serial PRIMARY KEY, credit_id integer NOT NULL REFERENCES credit_purchases(id) ON DELETE CASCADE, booking_code text NOT NULL DEFAULT '', delta_cents integer NOT NULL DEFAULT 0, reason text NOT NULL DEFAULT '', actor text NOT NULL DEFAULT 'system', created_at timestamp NOT NULL DEFAULT now())",
  'CREATE TABLE IF NOT EXISTS client_login_tokens (id serial PRIMARY KEY, client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE, token_hash text NOT NULL UNIQUE, expires_at timestamp NOT NULL, used_at timestamp, created_at timestamp NOT NULL DEFAULT now())',
  'CREATE TABLE IF NOT EXISTS client_sessions (id serial PRIMARY KEY, client_id integer NOT NULL REFERENCES clients(id) ON DELETE CASCADE, token_hash text NOT NULL UNIQUE, expires_at timestamp NOT NULL, created_at timestamp NOT NULL DEFAULT now())',
  'CREATE TABLE IF NOT EXISTS reviews (id serial PRIMARY KEY, booking_code text NOT NULL DEFAULT \'\', client_id integer REFERENCES clients(id) ON DELETE SET NULL, author_name text NOT NULL DEFAULT \'\', dog_name text NOT NULL DEFAULT \'\', rating integer NOT NULL DEFAULT 5, body text NOT NULL DEFAULT \'\', token text NOT NULL UNIQUE, published boolean NOT NULL DEFAULT false, requested_at timestamp, submitted_at timestamp, created_at timestamp NOT NULL DEFAULT now())',
  "CREATE TABLE IF NOT EXISTS waitlist_entries (id serial PRIMARY KEY, client_name text NOT NULL, email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', service_name text NOT NULL DEFAULT '', preferred_date text NOT NULL DEFAULT '', preferred_time text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'waiting', notified_at timestamp, created_at timestamp NOT NULL DEFAULT now())",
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
