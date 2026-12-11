import PublicShell from '../../src/components/public/PublicShell.tsx';
import PricingMatrixView from '../../src/components/public/PricingMatrixView.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export default async function PricingPage() {
  const { settings, services } = await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <PricingMatrixView settings={settings} services={services} />
    </PublicShell>
  );
}
