import { Suspense } from 'react';
import PublicShell from '../../src/components/public/PublicShell.tsx';
import BookingRoute from '../../src/components/public/BookingRoute.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

// The booking page must show the live gateway switch, prices, slots and money
// rule, so it is never served from a route cache.
export const dynamic = 'force-dynamic';

export default async function BookingPage() {
  const { settings, services, publicGateways, paymentTiming, depositPercent, taxConfig } =
    await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <BookingRoute
          settings={settings}
          services={services}
          publicGateways={publicGateways}
          paymentTiming={paymentTiming}
          depositPercent={depositPercent}
          taxConfig={taxConfig}
        />
      </Suspense>
    </PublicShell>
  );
}
