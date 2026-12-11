import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import './globals.css';
import { db } from '../src/db/index.ts';
import { siteSettings } from '../src/db/schema.ts';
import { getPublicSiteBundle } from '../src/lib/public-data.ts';
import type { SeoConfig } from '../src/lib/types.ts';
import {
  fraunces,
  jakarta,
  cormorant,
  manrope,
  bricolage,
  dmSans,
  playfair,
  publicSans,
  archivo,
  jetbrainsMono,
  spaceGrotesk,
  baloo,
  anton,
  instrumentSerif,
} from '../src/lib/fonts.ts';

const FALLBACK_TITLE = 'FireGroom | Online Dog Grooming Booking & Studio Management';
const FALLBACK_DESCRIPTION =
  'Online dog grooming booking, transparent breed-size pricing packages, multi-dog appointments, and full salon CMS.';
const FALLBACK_OG_DESCRIPTION =
  'Book single or multi-dog grooming appointments online with transparent breed-size pricing.';

function siteUrl(): string {
  const raw =
    process.env['NEXT_PUBLIC_SITE_URL'] ??
    process.env['NEXT_PUBLIC_APP_URL'] ??
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

/** SEO columns are not part of the slim public bundle, so read them directly. */
const readSeoRow = unstable_cache(
  async () => {
    const [row] = await db
      .select({
        businessName: siteSettings.businessName,
        tagline: siteSettings.tagline,
        seoConfig: siteSettings.seoConfig,
      })
      .from(siteSettings)
      .limit(1);
    return row ?? null;
  },
  ['layout-seo-settings'],
  { revalidate: 300, tags: ['public-site'] },
);

export async function generateMetadata(): Promise<Metadata> {
  let businessName = 'FireGroom';
  let tagline = '';
  let seo: SeoConfig | null = null;

  try {
    const { settings } = await getPublicSiteBundle();
    businessName = settings.businessName || businessName;
    tagline = settings.tagline || '';
  } catch {
    // Empty or unreachable database: keep the fallback copy.
  }

  try {
    const row = await readSeoRow();
    if (row) {
      businessName = row.businessName || businessName;
      tagline = tagline || row.tagline || '';
      seo = (row.seoConfig as SeoConfig | null) ?? null;
    }
  } catch {
    seo = null;
  }

  const titleTemplate = seo?.titleTemplate?.trim() || `%s | ${businessName}`;
  const defaultTitle = seo?.ogTitle?.trim() || businessName || FALLBACK_TITLE;
  const description =
    seo?.defaultDescription?.trim() || tagline || FALLBACK_DESCRIPTION;
  const ogTitle = seo?.ogTitle?.trim() || defaultTitle;
  const ogDescription = seo?.ogDescription?.trim() || description || FALLBACK_OG_DESCRIPTION;
  const canonical = seo?.canonicalUrl?.trim();

  return {
    metadataBase: new URL(canonical || siteUrl()),
    title: {
      default: defaultTitle,
      template: titleTemplate.includes('%s') ? titleTemplate : `%s | ${businessName}`,
    },
    description,
    alternates: canonical ? { canonical } : undefined,
    robots: seo?.robotsIndex === false ? { index: false, follow: true } : undefined,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: 'website',
      siteName: businessName,
      url: canonical || siteUrl(),
      images: seo?.ogImage ? [{ url: seo.ogImage }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDescription,
      images: seo?.ogImage ? [seo.ogImage] : undefined,
    },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={[
        fraunces.variable,
        jakarta.variable,
        cormorant.variable,
        manrope.variable,
        bricolage.variable,
        dmSans.variable,
        playfair.variable,
        publicSans.variable,
        archivo.variable,
        jetbrainsMono.variable,
        spaceGrotesk.variable,
        baloo.variable,
        anton.variable,
        instrumentSerif.variable,
      ].join(' ')}
    >
      <body suppressHydrationWarning className="antialiased">
        {children}
      </body>
    </html>
  );
}
