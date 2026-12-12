import type { Metadata } from 'next';
import PublicShell from '../../src/components/public/PublicShell.tsx';
import WaitlistForm from '../../src/components/public/WaitlistForm.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Join the waiting list',
  robots: { index: true, follow: true },
};

export default async function WaitlistPage() {
  const { settings } = await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <section className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-16">
        <WaitlistForm studioName={settings.businessName} />
      </section>
    </PublicShell>
  );
}
