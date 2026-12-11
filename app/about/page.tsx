import PublicShell from '../../src/components/public/PublicShell.tsx';
import PuckPage from '../../src/components/public/PuckPage.tsx';
import { getPublicPageBySlug } from '../../src/lib/public-data.ts';

// Cached in the data layer; rebuilt on admin publish.
export const revalidate = 300;

export default async function AboutPage() {
  const { settings, services, page } = await getPublicPageBySlug('about');

  return (
    <PublicShell settings={settings}>
      {page && (
        <PuckPage data={page.blocks} settings={settings} services={services} />
      )}
    </PublicShell>
  );
}
