import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { blogPosts, cmsPages, siteSettings } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { toPuckData } from '../../../../src/lib/puck/data.ts';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      kind: 'page' | 'blog' | 'blog_delete' | 'theme';
      page?: {
        slug: string;
        title: string;
        seoTitle: string;
        seoDescription: string;
        /** Puck page data. */
        data?: unknown;
        /** Legacy block array, accepted for older clients. */
        blocks?: unknown;
      };
      post?: {
        id?: number;
        slug: string;
        title: string;
        excerpt: string;
        content: string;
        category: string;
        author: string;
        coverImage: string;
        readTimeMinutes: number;
        published: boolean;
      };
      postId?: number;
      themeId?: string;
    };

    if (body.kind === 'theme' && body.themeId) {
      const [settingsRow] = await db.select().from(siteSettings).limit(1);
      if (!settingsRow) {
        return NextResponse.json({ error: 'Settings missing' }, { status: 404 });
      }
      const [updated] = await db
        .update(siteSettings)
        .set({ activeThemeId: body.themeId, updatedAt: new Date() })
        .where(eq(siteSettings.id, settingsRow.id))
        .returning();
      revalidateTag('public-site');
      return NextResponse.json({ settings: updated });
    }

    if (body.kind === 'page' && body.page) {
      const p = body.page;
      const puckData = toPuckData(p.data ?? p.blocks);
      const [updated] = await db
        .update(cmsPages)
        .set({
          title: p.title,
          seoTitle: p.seoTitle,
          seoDescription: p.seoDescription,
          blocks: puckData,
          updatedAt: new Date(),
        })
        .where(eq(cmsPages.slug, p.slug))
        .returning();
      if (!updated) {
        return NextResponse.json({ error: 'Page not found' }, { status: 404 });
      }
      revalidateTag('public-site');
      return NextResponse.json({
        page: { ...updated, updatedAt: updated.updatedAt.toISOString() },
      });
    }

    if (body.kind === 'blog' && body.post) {
      const post = body.post;
      if (post.id) {
        const [updated] = await db
          .update(blogPosts)
          .set({
            slug: post.slug,
            title: post.title,
            excerpt: post.excerpt,
            content: post.content,
            category: post.category,
            author: post.author,
            coverImage: post.coverImage,
            readTimeMinutes: post.readTimeMinutes || 4,
            published: post.published,
            updatedAt: new Date(),
          })
          .where(eq(blogPosts.id, post.id))
          .returning();
        revalidateTag('public-site');
        return NextResponse.json({ post: updated });
      }
      const [created] = await db
        .insert(blogPosts)
        .values({
          slug: post.slug,
          title: post.title,
          excerpt: post.excerpt,
          content: post.content,
          category: post.category,
          author: post.author,
          coverImage: post.coverImage || '/images/blog_coat_care_1797009465546.jpg',
          readTimeMinutes: post.readTimeMinutes || 4,
          published: post.published,
        })
        .returning();
      revalidateTag('public-site');
      return NextResponse.json({ post: created });
    }

    if (body.kind === 'blog_delete' && body.postId) {
      await db.delete(blogPosts).where(eq(blogPosts.id, body.postId));
      revalidateTag('public-site');
      return NextResponse.json({ deletedId: body.postId });
    }

    return NextResponse.json({ error: 'Invalid CMS payload' }, { status: 400 });
  } catch (error) {
    console.error('Admin CMS update error:', error);
    return NextResponse.json({ error: 'Failed to save CMS change' }, { status: 500 });
  }
}
