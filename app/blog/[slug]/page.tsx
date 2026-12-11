import { notFound } from 'next/navigation';
import PublicShell from '../../../src/components/public/PublicShell.tsx';
import { BlogPostDetailView } from '../../../src/components/public/BlogPostView.tsx';
import { getPublicSiteBundle } from '../../../src/lib/public-data.ts';

// Cached in the data layer; rebuilt on admin publish.
export const revalidate = 300;

export async function generateStaticParams() {
  const { posts } = await getPublicSiteBundle();
  return posts.map((post) => ({ slug: post.slug }));
}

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
