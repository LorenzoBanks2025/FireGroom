import type { Metadata } from 'next';
import PublicShell from '../../src/components/public/PublicShell.tsx';
import ClientPortal from '../../src/components/public/ClientPortal.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your visits',
  robots: { index: false, follow: false },
};

/**
 * The client page. It opens from the sign-in link in an email, or from a
 * signed-in browser. A visit key never appears in a shareable link here.
 */
export default async function ClientPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const { settings } = await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <section className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-16">
        <ClientPortal
          token={typeof t === 'string' ? t : ''}
          studioName={settings.businessName}
        />
      </section>
    </PublicShell>
  );
}
