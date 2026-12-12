import type { Metadata } from 'next';
import PublicShell from '../../src/components/public/PublicShell.tsx';
import GalleryView from '../../src/components/public/GalleryView.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your dog photos',
  robots: { index: false, follow: false },
};

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const { settings } = await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <section className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16">
        <GalleryView token={typeof t === 'string' ? t : ''} studioName={settings.businessName} />
      </section>
    </PublicShell>
  );
}
