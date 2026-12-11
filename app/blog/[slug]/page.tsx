import { notFound } from 'next/navigation';
import PublicShell from '../../../src/components/public/PublicShell.tsx';
import { BlogPostDetailView } from '../../../src/components/public/BlogViews.tsx';
import { getPublicSiteBundle } from '../../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { settings, posts } = await getPublicSiteBundle();
  const post = posts.find((p) => p.slug === slug);
  if (!post) notFound();

  return (
    <PublicShell settings={settings}>
      <BlogPostDetailView settings={settings} post={post} />
    </PublicShell>
  );
}
