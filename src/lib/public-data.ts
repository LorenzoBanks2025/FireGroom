import { asc, desc, eq } from 'drizzle-orm';
import { unstable_cache } from 'next/cache';
import { db } from '../db/index.ts';
import { blogPosts, cmsPages, services, siteSettings } from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import { captchaSiteKey } from './captcha.ts';
import { normalizeTaxConfig } from './tax.ts';
import { toPuckData } from './puck/data.ts';
import { normalizeAdminBranding } from './branding.ts';
import type {
  BlogPostItem,
  CmsPageData,
  PaymentConfig,
  PaymentTiming,
  PublicSiteSettings,
  ServiceItem,
  SiteSettingsData,
  TaxConfig,
} from './types.ts';

export interface PublicGateway {
  id: string;
  label: string;
  instructions: string;
  accountHandle: string;
}

export interface PublicSiteBundle {
  settings: PublicSiteSettings;
  publicGateways: PublicGateway[];
  /** Share of the total the studio asks for at booking time. 0 means full. */
  depositPercent: number;
  /** When the studio takes the money: now, hold for pickup, or at pickup. */
  paymentTiming: PaymentTiming;
  /** Tax rule, so the page shows the same total the server charges. */
  taxConfig: TaxConfig;
  services: ServiceItem[];
  pages: CmsPageData[];
  posts: BlogPostItem[];
}

/** Used only when the database is unreachable during a production build. */
const FALLBACK_SETTINGS: PublicSiteSettings = {
  id: 0,
  businessName: 'FireGroom Atelier',
  tagline: 'Calm, breed-specific canine grooming.',
  logoUrl: '',
  phone: '',
  email: '',
  address: '',
  timezone: 'UTC',
  currency: 'USD',
  cancellationWindowHours: 24,
  slotIntervalMinutes: 60,
  activeThemeId: 'nordic-linen',
  operatingHours: [],
  analyticsConfig: {
    gaMeasurementId: '',
    gaEnabled: false,
    gaAnonymizeIp: true,
    fbPixelId: '',
    fbPixelEnabled: false,
    trackPageView: false,
    trackInitiateCheckout: false,
    trackSchedule: false,
  },
  calendarSyncConfig: {
    feedToken: '',
    includeClientNotes: false,
  },
};

function toPublicSettings(row: SiteSettingsData): PublicSiteSettings {
  return {
    id: row.id,
    businessName: row.businessName,
    tagline: row.tagline,
    logoUrl: row.logoUrl,
    phone: row.phone,
    email: row.email,
    address: row.address,
    timezone: row.timezone,
    currency: row.currency,
    cancellationWindowHours: row.cancellationWindowHours,
    slotIntervalMinutes: row.slotIntervalMinutes,
    activeThemeId: row.activeThemeId,
    operatingHours: row.operatingHours,
    analyticsConfig: row.analyticsConfig,
    calendarSyncConfig: row.calendarSyncConfig,
  };
}

async function loadPublicSiteBundle(): Promise<PublicSiteBundle> {
  await ensureSeeded();

  // One round trip window for all four reads.
  const [settingsRows, serviceRows, pageRows, postRows] = await Promise.all([
    db.select().from(siteSettings).limit(1),
    db
      .select()
      .from(services)
      .where(eq(services.active, true))
      .orderBy(asc(services.sortOrder), asc(services.id)),
    db.select().from(cmsPages),
    db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.published, true))
      .orderBy(desc(blogPosts.publishedAt)),
  ]);

  const settingsRow = settingsRows[0] as unknown as SiteSettingsData | undefined;
  if (!settingsRow) {
    throw new Error('Site settings are missing.');
  }

  const rawPayment = settingsRow.paymentConfig as PaymentConfig | undefined;
  const publicGateways: PublicGateway[] = rawPayment
    ? Object.entries(rawPayment.gateways)
        .filter(([, cfg]) => cfg.enabled)
        .map(([id, cfg]) => ({
          id,
          label: cfg.label,
          instructions: cfg.instructions,
          // Every listed method is paid online at the provider, so no handle
          // is shown. The studio only writes the short instructions.
          accountHandle: '',
        }))
    : [];

  // The bot check is on only when the studio saved both Turnstile keys.
  const turnstileSiteKey = await captchaSiteKey();

  return {
    settings: { ...toPublicSettings(settingsRow), turnstileSiteKey },
    publicGateways,
    depositPercent: Math.min(
      100,
      Math.max(0, Math.round(Number(rawPayment?.depositPercent ?? 0))),
    ),
    paymentTiming:
      rawPayment?.paymentTiming === 'authorize' || rawPayment?.paymentTiming === 'pay_at_pickup'
        ? rawPayment.paymentTiming
        : 'pay_now',
    taxConfig: normalizeTaxConfig(settingsRow.taxConfig),
    services: serviceRows as unknown as ServiceItem[],
    pages: pageRows.map((p) => ({
      ...p,
      blocks: toPuckData(p.blocks),
      updatedAt: p.updatedAt.toISOString(),
    })) as unknown as CmsPageData[],
    posts: postRows.map((p) => ({
      ...p,
      publishedAt: p.publishedAt.toISOString(),
    })) as unknown as BlogPostItem[],
  };
}

const emptyBundle = (): PublicSiteBundle => ({
  settings: FALLBACK_SETTINGS,
  publicGateways: [],
  depositPercent: 0,
  paymentTiming: 'pay_now',
  taxConfig: normalizeTaxConfig(null),
  services: [],
  pages: [],
  posts: [],
});

/**
 * Cached public content. Admin writes call revalidateTag('public-site'),
 * so published changes show up at once while repeat visits skip the database.
 */
export const getPublicSiteBundle = unstable_cache(
  async (): Promise<PublicSiteBundle> => {
    try {
      return await loadPublicSiteBundle();
    } catch (error) {
      // A production build without a reachable database must not fail.
      if (process.env.NEXT_PHASE === 'phase-production-build') {
        return emptyBundle();
      }
      throw error;
    }
  },
  ['public-site-bundle'],
  { revalidate: 300, tags: ['public-site'] },
);

/** Branding for the admin console and the setup installer. */
export const getAdminBranding = unstable_cache(
  async () => {
    try {
      await ensureSeeded();
      const [row] = await db
        .select({
          adminBranding: siteSettings.adminBranding,
          businessName: siteSettings.businessName,
          logoUrl: siteSettings.logoUrl,
        })
        .from(siteSettings)
        .limit(1);
      return {
        branding: normalizeAdminBranding(row?.adminBranding),
        businessName: row?.businessName ?? '',
        logoUrl: row?.logoUrl ?? '',
      };
    } catch (error) {
      if (process.env.NEXT_PHASE === 'phase-production-build') {
        return {
          branding: normalizeAdminBranding(null),
          businessName: '',
          logoUrl: '',
        };
      }
      throw error;
    }
  },
  ['admin-branding'],
  { revalidate: 300, tags: ['public-site'] },
);

export async function getPublicPageBySlug(slug: string) {
  const bundle = await getPublicSiteBundle();
  const page = bundle.pages.find((p) => p.slug === slug) ?? null;
  return { ...bundle, page };
}
