import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { blogPosts, cmsPages, services, siteSettings } from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import type {
  BlogPostItem,
  CmsPageData,
  PaymentConfig,
  ServiceItem,
  SiteSettingsData,
} from './types.ts';

export async function getPublicSiteBundle() {
  await ensureSeeded();

  const [settingsRow] = await db.select().from(siteSettings).limit(1);
  const serviceRows = await db
    .select()
    .from(services)
    .where(eq(services.active, true))
    .orderBy(asc(services.sortOrder), asc(services.id));
  const pageRows = await db.select().from(cmsPages);
  const postRows = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.published, true))
    .orderBy(desc(blogPosts.publishedAt));

  const settings = settingsRow as unknown as SiteSettingsData;
  const rawPayment = settingsRow?.paymentConfig as PaymentConfig | undefined;
  const publicGateways = rawPayment
    ? Object.entries(rawPayment.gateways)
        .filter(([, cfg]) => cfg.enabled)
        .map(([id, cfg]) => ({
          id,
          label: cfg.label,
          instructions: cfg.instructions,
          accountHandle: id === 'venmo' || id === 'cashapp' ? cfg.accountHandle : '',
        }))
    : [];

  return {
    settings,
    publicGateways,
    services: serviceRows as unknown as ServiceItem[],
    pages: pageRows.map((p) => ({
      ...p,
      updatedAt: p.updatedAt.toISOString(),
    })) as unknown as CmsPageData[],
    posts: postRows.map((p) => ({
      ...p,
      publishedAt: p.publishedAt.toISOString(),
    })) as unknown as BlogPostItem[],
  };
}

export async function getPublicPageBySlug(slug: string) {
  const bundle = await getPublicSiteBundle();
  const page = bundle.pages.find((p) => p.slug === slug) ?? null;
  return { ...bundle, page };
}
