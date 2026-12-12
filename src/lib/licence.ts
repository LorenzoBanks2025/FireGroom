import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siteSettings } from '../db/schema.ts';
import type { LicenceConfig } from './types.ts';
import { readLicenceConfig } from './licence-rules.ts';
import { verifyLicenceKey, type LicenceCheck } from './licence-verify.ts';

/**
 * The database side of the licence check. The key lives in
 * site_settings.licence_config, so it travels with the studio backup.
 */
export async function readLicenceFromDb(): Promise<LicenceConfig> {
  const [row] = await db
    .select({ licenceConfig: siteSettings.licenceConfig })
    .from(siteSettings)
    .limit(1);
  return readLicenceConfig(row?.licenceConfig);
}

async function writeLicence(patch: Partial<LicenceConfig>): Promise<LicenceConfig> {
  const current = await readLicenceFromDb();
  const next: LicenceConfig = {
    ...current,
    ...patch,
    checkedAt: new Date().toISOString(),
  };
  const [row] = await db
    .select({ id: siteSettings.id })
    .from(siteSettings)
    .limit(1);
  if (!row) throw new Error('Settings are missing.');
  const [updated] = await db
    .update(siteSettings)
    .set({ licenceConfig: next, updatedAt: new Date() })
    .where(eq(siteSettings.id, row.id))
    .returning();
  return readLicenceConfig(updated?.licenceConfig);
}

/** Checks a pasted key and keeps the result. An empty key clears the licence. */
export async function saveLicenceKey(rawKey: string): Promise<{
  config: LicenceConfig;
  check: LicenceCheck;
}> {
  const key = rawKey.trim();
  if (!key) {
    const config = await writeLicence({
      key: '',
      status: 'unlicensed',
      licensee: '',
      plan: '',
      expiresAt: null,
    });
    return { config, check: { ...verifyLicenceKey(''), reason: 'The key was removed.' } };
  }

  const check = verifyLicenceKey(key);
  const config = await writeLicence({
    key,
    status: check.status,
    licensee: check.licensee,
    plan: check.plan,
    expiresAt: check.expiresAt,
  });
  return { config, check };
}

export async function saveLicenceUpdateUrl(url: string): Promise<LicenceConfig> {
  return writeLicence({ updateUrl: url.trim() });
}

export interface UpdateCheck {
  ok: boolean;
  currentVersion: string;
  latestVersion: string | null;
  message: string;
}

/**
 * Reads a small JSON file from the studio's update address:
 * { "version": "2.1.0", "notes": "..." }. No address means no network call.
 */
export async function checkForUpdates(config: LicenceConfig): Promise<UpdateCheck> {
  const currentVersion = process.env.APP_VERSION ?? '1.0.0';
  if (!config.updateUrl) {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      message: 'Add an update address first.',
    };
  }
  if (!/^https:\/\//i.test(config.updateUrl)) {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      message: 'The update address must start with https://',
    };
  }

  try {
    const response = await fetch(config.updateUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      return {
        ok: false,
        currentVersion,
        latestVersion: null,
        message: `The update address answered ${response.status}.`,
      };
    }
    const body = (await response.json()) as { version?: unknown };
    const latestVersion = typeof body.version === 'string' ? body.version : '';
    if (!latestVersion) {
      return {
        ok: false,
        currentVersion,
        latestVersion: null,
        message: 'The update file has no version field.',
      };
    }
    const newer = latestVersion !== currentVersion;
    return {
      ok: true,
      currentVersion,
      latestVersion,
      message: newer
        ? `Version ${latestVersion} is out. This install runs ${currentVersion}.`
        : `This install runs the latest version (${currentVersion}).`,
    };
  } catch {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      message: 'The update address did not answer.',
    };
  }
}
