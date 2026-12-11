'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Markdown from 'react-markdown';
import { THEMES } from '../../lib/themes.ts';
import type { BlogPostItem, SiteSettingsData } from '../../lib/types.ts';

export function BlogIndexView({
  settings,
  posts,
}: {
  settings: SiteSettingsData;
  posts: BlogPostItem[];
}) {
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(posts.map((p) => p.category)))],
    [posts],
  );

  const visiblePosts =
    selectedCategory === 'All'
      ? posts
      : posts.filter((p) => p.category === selectedCategory);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1
            className="text-4xl sm:text-5xl font-semibold tracking-tight"
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            Coat Care & Grooming Journal
          </h1>
          <p className="text-base" style={{ color: theme.palette.muted }}>
            Practical guidance from our master stylists on brushing routines, puppy prep, and healthy coat maintenance.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter Blog Categories"
          className={`inline-flex flex-wrap p-1 gap-1 border ${theme.geometry.buttonClass}`}
          style={{
            backgroundColor: theme.palette.surfaceAlt,
            borderColor: theme.palette.border,
          }}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${theme.geometry.buttonClass}`}
                style={{
                  backgroundColor: active ? theme.palette.accent : 'transparent',
                  color: active ? theme.palette.accentInk : theme.palette.muted,
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
        {visiblePosts.map((post) => (
          <article
            key={post.id}
            className={`overflow-hidden flex flex-col justify-between border ${theme.geometry.cardClass}`}
            style={{
              backgroundColor: theme.palette.surface,
              borderColor: theme.palette.border,
            }}
          >
            <div>
              <div className="relative aspect-[4/3] overflow-hidden bg-neutral-200/40">
                <Image
                  src={post.coverImage}
                  alt={post.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
              <div className="p-6 space-y-3">
                <div className="flex items-center gap-2 text-xs" style={{ color: theme.palette.muted }}>
                  <span>{post.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.readTimeMinutes} min read</span>
                </div>
                <h2
                  className="text-xl font-semibold leading-snug"
                  style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                >
                  <Link href={`/blog/${post.slug}`} className="hover:underline">
                    {post.title}
                  </Link>
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                  {post.excerpt}
                </p>
              </div>
            </div>
            <div className="px-6 pb-6">
              <Link
                href={`/blog/${post.slug}`}
                className="text-xs font-semibold underline underline-offset-4"
                style={{ color: theme.palette.accent }}
              >
                Read Article →
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function BlogPostDetailView({
  settings,
  post,
}: {
  settings: SiteSettingsData;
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
