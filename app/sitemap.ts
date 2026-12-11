import type { MetadataRoute } from 'next';
import { getPublicSiteBundle } from '../src/lib/public-data.ts';

function siteUrl(): string {
  const raw =
    process.env['NEXT_PUBLIC_SITE_URL'] ??
    process.env['NEXT_PUBLIC_APP_URL'] ??
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

const STATIC_ROUTES: Array<{
  path: string;
  priority: number;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
}> = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/pricing', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/booking', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/blog', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/faq', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const now = new Date();

  const staticEntries = STATIC_ROUTES.map((route) => ({
    url: `${base}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  try {
    const { posts } = await getPublicSiteBundle();
    const postEntries = posts.map((post) => ({
      url: `${base}/blog/${post.slug}`,
      lastModified: post.publishedAt ? new Date(post.publishedAt) : now,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    }));
    return [...staticEntries, ...postEntries];
  } catch {
    // A build without a reachable database still ships a valid sitemap.
    return staticEntries;
  }
}
