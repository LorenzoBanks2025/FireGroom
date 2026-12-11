import PublicShell from '../../src/components/public/PublicShell.tsx';
import { BlogIndexView } from '../../src/components/public/BlogViews.tsx';
import { getPublicSiteBundle } from '../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export default async function BlogPage() {
  const { settings, posts } = await getPublicSiteBundle();

  return (
    <PublicShell settings={settings}>
      <BlogIndexView settings={settings} posts={posts} />
    </PublicShell>
  );
}
