import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siteSettings } from '../db/schema.ts';
import { sendEmail } from './notifications/email.ts';
import type { AlertConfig } from './types.ts';

/**
 * Owner alerts: the studio hears about a broken money move or an error spike
 * before a client calls. An alert never throws into the code that made it.
 */

/** The same alert waits this long before it can go out again. */
export const ALERT_THROTTLE_MS = 10 * 60 * 1000;

export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  enabled: false,
  email: '',
  onPaymentFailure: true,
  onWebhookFailure: true,
  onErrorSpike: true,
  errorThresholdPerHour: 10,
  dailyDigest: false,
};

/** Fills the gaps when a saved config comes from an older version. */
export function normalizeAlertConfig(raw: unknown): AlertConfig {
  const value = (raw ?? {}) as Partial<AlertConfig>;
  const threshold = Number(value.errorThresholdPerHour);
  return {
    enabled: Boolean(value.enabled),
    email: typeof value.email === 'string' ? value.email.trim() : '',
    onPaymentFailure: value.onPaymentFailure ?? DEFAULT_ALERT_CONFIG.onPaymentFailure,
    onWebhookFailure: value.onWebhookFailure ?? DEFAULT_ALERT_CONFIG.onWebhookFailure,
    onErrorSpike: value.onErrorSpike ?? DEFAULT_ALERT_CONFIG.onErrorSpike,
    errorThresholdPerHour:
      Number.isFinite(threshold) && threshold >= 1
        ? Math.min(500, Math.round(threshold))
        : DEFAULT_ALERT_CONFIG.errorThresholdPerHour,
    dailyDigest: Boolean(value.dailyDigest),
  };
}

/** True when the studio wants this kind of alert and gave an address. */
export function shouldAlert(
  config: AlertConfig,
  flag: 'onPaymentFailure' | 'onWebhookFailure' | 'onErrorSpike',
): boolean {
  return Boolean(config.enabled && config.email.trim() && config[flag]);
}

/** True when the error count in one hour reaches the studio's limit. */
export function spikeDetected(count: number, config: AlertConfig): boolean {
  const threshold = Math.max(1, Math.round(config.errorThresholdPerHour || 1));
  return count >= threshold;
}

// The throttle lives in the server process. That is enough for one install,
// and a restart only makes the next alert arrive sooner.
const lastSentAt = new Map<string, number>();

export function resetAlertThrottle(): void {
  lastSentAt.clear();
}

/** True when this key may alert now. It records the time when it says yes. */
export function claimAlertSlot(key: string, now: number = Date.now()): boolean {
  const previous = lastSentAt.get(key) ?? 0;
  if (now - previous < ALERT_THROTTLE_MS) return false;
  lastSentAt.set(key, now);
  return true;
}

/** True when this key was used inside the throttle window. Read only. */
export function alertInCooldown(key: string, now: number = Date.now()): boolean {
  const previous = lastSentAt.get(key);
  return previous !== undefined && now - previous < ALERT_THROTTLE_MS;
}

export async function readAlertConfig(): Promise<AlertConfig> {
  try {
    const [row] = await db
      .select({ alertConfig: siteSettings.alertConfig })
      .from(siteSettings)
      .limit(1);
    return normalizeAlertConfig(row?.alertConfig);
  } catch {
    return DEFAULT_ALERT_CONFIG;
  }
}

/** How many errors were written to the log in the last hour. */
export async function countRecentErrors(): Promise<number> {
  try {
    const result = await db.execute(
      sql.raw(
        `SELECT count(*)::int AS count FROM error_logs WHERE created_at > now() - interval '1 hour'`,
      ),
    );
    const rows = result as unknown as { rows?: Array<{ count?: number | string }> };
    const value = Number(rows.rows?.[0]?.count ?? 0);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export type AlertResult = 'sent' | 'skipped' | 'throttled' | 'failed';

/**
 * Sends one alert to the owner. `key` groups repeats of the same problem, so a
 * stampede of failed webhooks sends one email, not fifty.
 */
export async function sendOwnerAlert(params: {
  subject: string;
  body: string;
  key: string;
  /** Skip the throttle for a test the admin asked for. */
  force?: boolean;
}): Promise<AlertResult> {
  try {
    const config = await readAlertConfig();
    if (!config.enabled || !config.email.trim()) return 'skipped';
    if (!params.force && !claimAlertSlot(params.key)) return 'throttled';

    const result = await sendEmail({
      to: config.email,
      subject: params.subject.slice(0, 200),
      text: params.body,
    });
    if (result.status === 'sent') return 'sent';
    if (result.status === 'failed') {
      console.error('Owner alert failed:', result.error);
      return 'failed';
    }
    return 'skipped';
  } catch (error) {
    console.error('Owner alert error:', error);
    return 'failed';
  }
}

/** Checks the last hour of the error log and alerts once per spike. */
export async function checkErrorSpike(): Promise<{ alerted: boolean; count: number }> {
  const config = await readAlertConfig();
  if (!shouldAlert(config, 'onErrorSpike')) return { alerted: false, count: 0 };

  const count = await countRecentErrors();
  if (!spikeDetected(count, config)) return { alerted: false, count };

  const result = await sendOwnerAlert({
    key: 'error-spike',
    subject: `FireGroom: ${count} errors in the last hour`,
    body: [
      `The app logged ${count} errors in the last hour.`,
      `Your alert limit is ${config.errorThresholdPerHour} per hour.`,
      '',
      'Open the admin panel, then System -> Backups & Error Log, to see them.',
    ].join('\n'),
  });
  return { alerted: result === 'sent', count };
}
