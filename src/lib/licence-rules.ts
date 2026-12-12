import type { LicenceConfig } from './types.ts';

/**
 * The pure part of the licence check. It reads no key and touches no database,
 * so the admin screen and the server can both use it.
 *
 * A licence never locks the studio out. A missing or broken key only shows a
 * note in the admin panel, because a groomer must always be able to work.
 */
export const DEFAULT_LICENCE_CONFIG: LicenceConfig = {
  key: '',
  status: 'unlicensed',
  licensee: '',
  plan: '',
  expiresAt: null,
  checkedAt: null,
  updateUrl: '',
};

const STATUSES: LicenceConfig['status'][] = ['unlicensed', 'valid', 'invalid', 'expired'];

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Fills every field, so an empty or older settings value is still safe. */
export function readLicenceConfig(raw: unknown): LicenceConfig {
  const value = (raw ?? {}) as Partial<LicenceConfig>;
  const status = STATUSES.includes(value.status as LicenceConfig['status'])
    ? (value.status as LicenceConfig['status'])
    : 'unlicensed';
  return {
    key: text(value.key).trim(),
    status,
    licensee: text(value.licensee).trim(),
    plan: text(value.plan).trim(),
    expiresAt: text(value.expiresAt) || null,
    checkedAt: text(value.checkedAt) || null,
    updateUrl: text(value.updateUrl).trim(),
  };
}

/** True when the studio should see a note about the licence. */
export function licenceNeedsAttention(config: LicenceConfig): boolean {
  return config.status !== 'valid' || isExpired(config.expiresAt);
}

/** A short sentence for the admin header. Empty when all is well. */
export function licenceBanner(config: LicenceConfig): string {
  if (config.status === 'valid') {
    if (isExpired(config.expiresAt)) {
      return `The licence for ${config.licensee || 'this studio'} ran out on ${config.expiresAt}. The studio still works. Renew it when you can.`;
    }
    return '';
  }
  if (config.status === 'expired') {
    return 'The licence ran out. The studio still works. Add a new key to clear this note.';
  }
  if (config.status === 'invalid') {
    return 'The licence key does not match this product. The studio still works. Paste a valid key in Licence.';
  }
  return 'No licence key is saved yet. The studio works as normal. Add the key in Licence.';
}

export function licenceStatusLabel(status: LicenceConfig['status']): string {
  if (status === 'valid') return 'Valid';
  if (status === 'expired') return 'Expired';
  if (status === 'invalid') return 'Not valid';
  return 'No key saved';
}

/** True when the end date is a real date that has already passed. */
export function isExpired(expiresAt: string | null, now: Date = new Date()): boolean {
  if (!expiresAt) return false;
  const end = new Date(expiresAt);
  if (Number.isNaN(end.getTime())) return false;
  return end.getTime() < now.getTime();
}

/** The last day is inclusive, so a key made for one month serves the month. */
export function daysLeft(expiresAt: string | null, now: Date = new Date()): number | null {
  if (!expiresAt) return null;
  const end = new Date(expiresAt);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
}
