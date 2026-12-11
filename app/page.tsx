import Image from 'next/image';
import Link from 'next/link';
import PublicShell from '../src/components/public/PublicShell.tsx';
import CmsBlockRenderer from '../src/components/public/CmsBlockRenderer.tsx';
import { getPublicPageBySlug } from '../src/lib/public-data.ts';
import { THEMES } from '../src/lib/themes.ts';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { settings, services, posts, page } = await getPublicPageBySlug('home');
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];
  const recentPosts = posts.slice(0, 3);

  return (
    <PublicShell settings={settings}>
      {page && (
        <CmsBlockRenderer
          blocks={page.blocks}
          settings={settings}
          services={services}
        />
      )}

      {/* Latest Coat Care Journal Preview */}
      {recentPosts.length > 0 && (
        <section
          className="py-16"
          style={{
            borderTop: `1px solid ${theme.palette.border}`,
          }}
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex items-end justify-between gap-4">
              <div className="space-y-1">
                <h2
                  className="text-2xl sm:text-3xl font-semibold tracking-tight"
                  style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                >
                  From the Coat Care Journal
                </h2>
                <p className="text-sm" style={{ color: theme.palette.muted }}>
                  Seasonal brushing guides and puppy tips from our stylists.
                </p>
              </div>
              <Link
                href="/blog"
                className="text-sm font-semibold underline underline-offset-4 whitespace-nowrap shrink-0"
                style={{ color: theme.palette.ink }}
              >
                All Articles →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {recentPosts.map((post) => (
                <article
                  key={post.id}
                  className={`overflow-hidden border ${theme.geometry.cardClass}`}
                  style={{
                    backgroundColor: theme.palette.surface,
                    borderColor: theme.palette.border,
                  }}
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <Image
                      src={post.coverImage}
                      alt={post.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      referrerPolicy="no-referrer"
                      className="object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs" style={{ color: theme.palette.muted }}>
                      <span>{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.readTimeMinutes} min read</span>
                    </div>
                    <h3
                      className="text-lg font-semibold leading-snug"
                      style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                    >
                      <Link href={`/blog/${post.slug}`} className="hover:underline">
                        {post.title}
                      </Link>
                    </h3>
                    <p className="text-xs leading-relaxed" style={{ color: theme.palette.muted }}>
                      {post.excerpt}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </PublicShell>
  );
}
