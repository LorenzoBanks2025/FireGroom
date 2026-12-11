import PublicShell from '../../src/components/public/PublicShell.tsx';
import CmsBlockRenderer from '../../src/components/public/CmsBlockRenderer.tsx';
import { getPublicPageBySlug } from '../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export default async function AboutPage() {
  const { settings, services, page } = await getPublicPageBySlug('about');

  return (
    <PublicShell settings={settings}>
      {page && (
        <CmsBlockRenderer
          blocks={page.blocks}
          settings={settings}
          services={services}
        />
      )}
    </PublicShell>
  );
}
