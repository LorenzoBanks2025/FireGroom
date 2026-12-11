'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Markdown from 'react-markdown';
import { THEMES } from '../../lib/themes.ts';
import type { BlogPostItem, PublicSiteSettings } from '../../lib/types.ts';

export function BlogPostDetailView({
  settings,
  post,
}: {
  settings: PublicSiteSettings;
  post: BlogPostItem;
}) {
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];

  return (
    <article className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20 space-y-8">
      <div className="space-y-4">
        <Link
          href="/blog"
          className="text-xs font-semibold hover:underline"
          style={{ color: theme.palette.muted }}
        >
          ← Back to Journal
        </Link>
        <div className="flex items-center gap-2 text-xs" style={{ color: theme.palette.muted }}>
          <span>{post.category}</span>
          <span aria-hidden="true">·</span>
          <span>{post.readTimeMinutes} min read</span>
          <span aria-hidden="true">·</span>
          <span>{post.author}</span>
        </div>
        <h1
          className="text-3xl sm:text-5xl font-semibold leading-tight"
          style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
        >
          {post.title}
        </h1>
      </div>

      <div
        className={`relative aspect-[16/10] overflow-hidden border ${theme.geometry.cardClass}`}
        style={{ borderColor: theme.palette.border }}
      >
        <Image
          src={post.coverImage}
          alt={post.title}
          fill
          sizes="(max-width: 768px) 100vw, 768px"
          referrerPolicy="no-referrer"
          className="object-cover"
        />
      </div>

      <div
        className="prose prose-neutral max-w-none leading-relaxed space-y-4"
        style={{ color: theme.palette.ink }}
      >
        <Markdown>{post.content}</Markdown>
      </div>

      <div
        className={`p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${theme.geometry.cardClass}`}
        style={{
          backgroundColor: theme.palette.surfaceAlt,
          borderColor: theme.palette.border,
        }}
      >
        <div>
          <p className="font-semibold text-base" style={{ color: theme.palette.ink }}>
            Ready for a calm coat refresh?
          </p>
          <p className="text-xs" style={{ color: theme.palette.muted }}>
            Book your dog’s appointment online in under two minutes.
          </p>
        </div>
        <Link
          href="/booking"
          className={`px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 ${theme.geometry.buttonClass}`}
          style={{
            backgroundColor: theme.palette.accent,
            color: theme.palette.accentInk,
          }}
        >
          Book Now
        </Link>
      </div>
    </article>
  );
}
