import PublicShell from '../../src/components/public/PublicShell.tsx';
import BookingExperience from '../../src/components/public/BookingExperience.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';
import type { DogSize } from '../../src/lib/types.ts';

export const dynamic = 'force-dynamic';

export default async function BookingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; service?: string; size?: string }>;
}) {
  const params = await searchParams;
  const { settings, services, publicGateways } = await getPublicSiteBundle();
  const initialServiceId = params.service ? Number(params.service) : undefined;
  const validSizes: DogSize[] = ['small', 'medium', 'large', 'xl'];
  const initialSize = validSizes.includes(params.size as DogSize)
    ? (params.size as DogSize)
    : 'medium';

  return (
    <PublicShell settings={settings}>
      <BookingExperience
        settings={settings}
        services={services}
        publicGateways={publicGateways}
        initialTab={params.tab}
        initialServiceId={initialServiceId}
        initialSize={initialSize}
      />
    </PublicShell>
  );
}
