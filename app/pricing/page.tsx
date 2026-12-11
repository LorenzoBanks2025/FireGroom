import PublicShell from '../../src/components/public/PublicShell.tsx';
import PricingMatrixView from '../../src/components/public/PricingMatrixView.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

// Cached in the data layer; rebuilt on admin publish.
export const revalidate = 300;

export default async function PricingPage() {
  const { settings, services } = await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <PricingMatrixView settings={settings} services={services} />
    </PublicShell>
  );
}
