import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { appSecrets } from '../db/schema.ts';

export interface SecretDefinition {
  name: string;
  label: string;
  group: 'Email' | 'SMS' | 'Payments' | 'Security' | 'Platform';
  required: boolean;
  docsUrl: string;
  help: string;
}

/**
 * Every key the app can read. Environment variables win over saved values,
 * so a host-level setting always stays in control.
 */
export const SECRET_DEFINITIONS: SecretDefinition[] = [
  {
    name: 'RESEND_API_KEY',
    label: 'Resend API key',
    group: 'Email',
    required: false,
    docsUrl: 'https://resend.com/api-keys',
    help: 'Sends booking confirmations and password reset links.',
  },
  {
    name: 'EMAIL_FROM',
    label: 'Sender address',
    group: 'Email',
    required: false,
    docsUrl: 'https://resend.com/domains',
    help: 'A verified sender, for example "Studio <hello@yourstudio.com>".',
  },
  {
    name: 'TWILIO_ACCOUNT_SID',
    label: 'Twilio Account SID',
    group: 'SMS',
    required: false,
    docsUrl: 'https://console.twilio.com',
    help: 'Starts with AC. Found on the Twilio console home page.',
  },
  {
    name: 'TWILIO_AUTH_TOKEN',
    label: 'Twilio Auth Token',
    group: 'SMS',
    required: false,
    docsUrl: 'https://console.twilio.com',
    help: 'The secret next to the Account SID. Keep it private.',
  },
  {
    name: 'TWILIO_FROM_NUMBER',
    label: 'Twilio sender number',
    group: 'SMS',
    required: false,
    docsUrl: 'https://console.twilio.com/us1/develop/phone-numbers/manage/incoming',
    help: 'A Twilio number in E.164 format, for example +15035550100.',
  },
  {
    name: 'PAYPAL_CLIENT_ID',
    label: 'PayPal client ID',
    group: 'Payments',
    required: false,
    docsUrl: 'https://developer.paypal.com/dashboard/applications',
    help: 'Pays with PayPal. Venmo also pays through this account at checkout.',
  },
  {
    name: 'PAYPAL_CLIENT_SECRET',
    label: 'PayPal client secret',
    group: 'Payments',
    required: false,
    docsUrl: 'https://developer.paypal.com/dashboard/applications',
    help: 'The secret next to the client ID. Keep it private.',
  },
  {
    name: 'AUTHORIZE_NET_API_LOGIN_ID',
    label: 'Authorize.net API login ID',
    group: 'Payments',
    required: false,
    docsUrl: 'https://account.authorize.net/',
    help: 'Found under Account, API Credentials and Keys.',
  },
  {
    name: 'AUTHORIZE_NET_TRANSACTION_KEY',
    label: 'Authorize.net transaction key',
    group: 'Payments',
    required: false,
    docsUrl: 'https://account.authorize.net/',
    help: 'Pairs with the API login ID. It signs every payment request.',
  },
  {
    name: 'AUTHORIZE_NET_SIGNATURE_KEY',
    label: 'Authorize.net signature key',
    group: 'Payments',
    required: false,
    docsUrl: 'https://account.authorize.net/',
    help: 'Checks the webhook that marks a booking paid.',
  },
  {
    name: 'SQUARE_ACCESS_TOKEN',
    label: 'Square access token',
    group: 'Payments',
    required: false,
    docsUrl: 'https://developer.squareup.com/apps',
    help: 'Takes Cash App Pay and card payments through Square.',
  },
  {
    name: 'SQUARE_LOCATION_ID',
    label: 'Square location ID',
    group: 'Payments',
    required: false,
    docsUrl: 'https://developer.squareup.com/apps',
    help: 'The location that receives the money. Found under Locations.',
  },
  {
    name: 'SQUARE_WEBHOOK_SIGNATURE_KEY',
    label: 'Square webhook signature key',
    group: 'Payments',
    required: false,
    docsUrl: 'https://developer.squareup.com/apps',
    help: 'Checks the webhook that marks a Cash App booking paid.',
  },
  {
    name: 'GOCARDLESS_ACCESS_TOKEN',
    label: 'GoCardless access token',
    group: 'Payments',
    required: false,
    docsUrl: 'https://manage.gocardless.com/developers/api-tokens',
    help: 'Collects bank payments (ACH in the US).',
  },
  {
    name: 'GOCARDLESS_WEBHOOK_SECRET',
    label: 'GoCardless webhook secret',
    group: 'Payments',
    required: false,
    docsUrl: 'https://manage.gocardless.com/developers/webhooks',
    help: 'Checks the webhook that marks a bank payment paid.',
  },
  {
    name: 'TURNSTILE_SITE_KEY',
    label: 'Cloudflare Turnstile site key',
    group: 'Security',
    required: false,
    docsUrl: 'https://dash.cloudflare.com/?to=/:account/turnstile',
    help: 'Public key for the bot check on the booking form.',
  },
  {
    name: 'TURNSTILE_SECRET_KEY',
    label: 'Cloudflare Turnstile secret key',
    group: 'Security',
    required: false,
    docsUrl: 'https://dash.cloudflare.com/?to=/:account/turnstile',
    help: 'Checks the bot token before a booking is saved.',
  },
  {
    name: 'STRIPE_SECRET_KEY',
    label: 'Stripe secret key',
    group: 'Payments',
    required: false,
    docsUrl: 'https://dashboard.stripe.com/apikeys',
    help: 'Turns on Stripe Checkout for card payments.',
  },
  {
    name: 'STRIPE_WEBHOOK_SECRET',
    label: 'Stripe webhook secret',
    group: 'Payments',
    required: false,
    docsUrl: 'https://dashboard.stripe.com/webhooks',
    help: 'Signing secret of the endpoint /api/webhooks/stripe. Marks bookings paid.',
  },
  {
    name: 'SESSION_SECRET',
    label: 'Session secret',
    group: 'Platform',
    required: true,
    docsUrl: 'https://firegroom.app/docs/deploy',
    help: '32+ random characters. Signs admin sessions. Set this in the environment for production.',
  },
  {
    name: 'SECRET_ENCRYPTION_KEY',
    label: 'Secret storage key',
    group: 'Platform',
    required: false,
    docsUrl: 'https://firegroom.app/docs/deploy',
    help: '32+ random characters. Encrypts the keys saved on this page. Falls back to SESSION_SECRET.',
  },
];

const KNOWN_SECRETS = new Map(SECRET_DEFINITIONS.map((d) => [d.name, d]));

export function isKnownSecret(name: string): boolean {
  return KNOWN_SECRETS.has(name);
}

let warnedAboutKey = false;

function masterKey(): Buffer | null {
  const raw = process.env['SECRET_ENCRYPTION_KEY'] || process.env['SESSION_SECRET'];
  if (!raw || raw.length < 16) {
    if (!warnedAboutKey && process.env['NODE_ENV'] === 'production') {
      warnedAboutKey = true;
      console.warn(
        'SECRET_ENCRYPTION_KEY and SESSION_SECRET are missing. Keys saved in the admin panel cannot be stored or read.',
      );
    }
    return null;
  }
  return crypto.scryptSync(raw, 'firegroom-secrets-v1', 32);
}

export function isSecretStorageReady(): boolean {
  return masterKey() !== null;
}

function encryptValue(plain: string): string | null {
  const key = masterKey();
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.');
}

function decryptValue(payload: string): string | null {
  const key = masterKey();
  if (!key) return null;
  const [version, iv, tag, ciphertext] = payload.split('.');
  if (version !== 'v1' || !iv || !tag || !ciphertext) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}

/** Encrypts one value with the same key as the service keys. */
export function encryptSecretValue(plain: string): string | null {
  return encryptValue(plain);
}

/** Decrypts a value written by encryptSecretValue. */
export function decryptSecretValue(payload: string): string | null {
  return decryptValue(payload);
}

/**
 * Reads a value that is encrypted, or one saved as plain text by an older
 * version. Returns an empty string when the value cannot be read.
 */
export function readSecretValue(stored: string | null | undefined): string {
  if (!stored) return '';
  return decryptValue(stored) ?? stored;
}

export function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `••••${value.slice(-4)}`;
}

/** Environment first, then the encrypted database value. */
export async function getSecret(name: string): Promise<string | null> {
  const fromEnv = process.env[name];
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  try {
    const [row] = await db.select().from(appSecrets).where(eq(appSecrets.name, name)).limit(1);
    if (!row) return null;
    const value = decryptValue(row.ciphertext);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export async function getSecretSource(name: string): Promise<'environment' | 'database' | 'missing'> {
  const fromEnv = process.env[name];
  if (fromEnv && fromEnv.trim()) return 'environment';
  try {
    const [row] = await db.select().from(appSecrets).where(eq(appSecrets.name, name)).limit(1);
    return row ? 'database' : 'missing';
  } catch {
    return 'missing';
  }
}

export async function setSecret(name: string, value: string): Promise<boolean> {
  const encrypted = encryptValue(value.trim());
  if (!encrypted) return false;
  const now = new Date();
  await db
    .insert(appSecrets)
    .values({ name, ciphertext: encrypted, updatedAt: now })
    .onConflictDoUpdate({
      target: appSecrets.name,
      set: { ciphertext: encrypted, updatedAt: now },
    });
  return true;
}

export async function deleteSecret(name: string): Promise<void> {
  await db.delete(appSecrets).where(eq(appSecrets.name, name));
}
