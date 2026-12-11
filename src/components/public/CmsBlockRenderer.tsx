'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { THEMES } from '../../lib/themes.ts';
import {
  formatCurrencyCents,
  getServicePriceForSize,
} from '../../lib/booking-logic.ts';
import type {
  CmsBlock,
  DogSize,
  ServiceItem,
  SiteSettingsData,
} from '../../lib/types.ts';

interface CmsBlockRendererProps {
  blocks: CmsBlock[];
  settings: SiteSettingsData;
  services: ServiceItem[];
}

function SafeImage({
  src,
  alt,
  className,
  style,
  priority = false,
}: {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-neutral-200/60 text-neutral-600 text-sm font-medium ${className ?? ''}`}
        style={style}
      >
        {alt}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        sizes="(max-width: 1024px) 100vw, 50vw"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
        style={style}
      />
    </div>
  );
}

const SIZE_LABELS: Array<{ id: DogSize; label: string; weight: string }> = [
  { id: 'small', label: 'Small', weight: 'Under 20 lbs' },
  { id: 'medium', label: 'Medium', weight: '20–45 lbs' },
  { id: 'large', label: 'Large', weight: '46–75 lbs' },
  { id: 'xl', label: 'XL', weight: '76+ lbs' },
];

export default function CmsBlockRenderer({
  blocks,
  settings,
  services,
}: CmsBlockRendererProps) {
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];
  const [selectedSize, setSelectedSize] = useState<DogSize>('medium');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const packages = services.filter((s) => s.category === 'package');

  return (
    <div className="space-y-0">
      {blocks.map((block) => {
        if (block.type === 'hero') {
          // Adapt Hero layout per theme!
          if (theme.geometry.heroLayout === 'editorial-overlay') {
            return (
              <section key={block.id} className="relative overflow-hidden py-16 lg:py-24">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div className="relative min-h-[460px] flex items-end overflow-hidden border" style={{ borderColor: theme.palette.border }}>
                    <div className="absolute inset-0">
                      <SafeImage
                        src={block.imageUrl}
                        alt={block.heading}
                        className="object-cover"
                        priority
                      />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/70 to-black/45" />
                    <div className="relative z-10 p-8 sm:p-12 max-w-3xl space-y-5">
                      <h1
                        className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-tight text-white"
                        style={{ fontFamily: theme.displayFontVar, textWrap: 'balance' }}
                      >
                        {block.heading}
                      </h1>
                      {block.subheading && (
                        <p className="text-base sm:text-lg text-neutral-200 leading-relaxed max-w-2xl">
                          {block.subheading}
                        </p>
                      )}
                      {block.ctaLabel && (
                        <div className="pt-2">
                          <Link
                            href={block.ctaHref || '/booking'}
                            className={`inline-flex items-center px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${theme.geometry.buttonClass}`}
                            style={{
                              backgroundColor: theme.palette.accent,
                              color: theme.palette.accentInk,
                            }}
                          >
                            {block.ctaLabel}
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          }

          if (theme.geometry.heroLayout === 'centered-frame') {
            return (
              <section key={block.id} className="py-16 lg:py-20">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10 text-center">
                  <div className="mx-auto max-w-3xl space-y-5">
                    <h1
                      className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-tight"
                      style={{
                        fontFamily: theme.displayFontVar,
                        color: theme.palette.ink,
                        textWrap: 'balance',
                      }}
                    >
                      {block.heading}
                    </h1>
                    {block.subheading && (
                      <p
                        className="text-base sm:text-lg leading-relaxed max-w-2xl mx-auto"
                        style={{ color: theme.palette.muted }}
                      >
                        {block.subheading}
                      </p>
                    )}
                    {block.ctaLabel && (
                      <div className="pt-2">
                        <Link
                          href={block.ctaHref || '/booking'}
                          className={`inline-flex items-center px-7 py-3.5 text-sm font-semibold ${theme.geometry.buttonClass}`}
                          style={{
                            backgroundColor: theme.palette.accent,
                            color: theme.palette.accentInk,
                          }}
                        >
                          {block.ctaLabel}
                        </Link>
                      </div>
                    )}
                  </div>
                  <div
                    className={`relative overflow-hidden aspect-[16/9] max-h-[500px] w-full ${theme.geometry.cardClass}`}
                    style={{ borderColor: theme.palette.border }}
                  >
                    <SafeImage
                      src={block.imageUrl}
                      alt={block.heading}
                      className="object-cover"
                      priority
                    />
                  </div>
                </div>
              </section>
            );
          }

          if (theme.geometry.heroLayout === 'swiss-grid') {
            return (
              <section
                key={block.id}
                className="py-12 lg:py-16"
                style={{ borderBottom: `2px solid ${theme.palette.ink}` }}
              >
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div
                    className="grid grid-cols-1 lg:grid-cols-12 items-stretch"
                    style={{ border: `2px solid ${theme.palette.ink}` }}
                  >
                    <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-between gap-8">
                      <div className="space-y-5">
                        <h1
                          className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08]"
                          style={{
                            fontFamily: theme.displayFontVar,
                            color: theme.palette.ink,
                            textWrap: 'balance',
                          }}
                        >
                          {block.heading}
                        </h1>
                        {block.subheading && (
                          <p
                            className="text-base leading-relaxed max-w-xl"
                            style={{ color: theme.palette.muted }}
                          >
                            {block.subheading}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        {block.ctaLabel && (
                          <Link
                            href={block.ctaHref || '/booking'}
                            className="inline-flex items-center px-6 py-3.5 text-sm font-semibold"
                            style={{
                              backgroundColor: theme.palette.accent,
                              color: theme.palette.accentInk,
                            }}
                          >
                            {block.ctaLabel}
                          </Link>
                        )}
                        <Link
                          href="/pricing"
                          className="inline-flex items-center px-5 py-3.5 text-sm font-semibold border"
                          style={{
                            borderColor: theme.palette.ink,
                            color: theme.palette.ink,
                          }}
                        >
                          Compare Rates
                        </Link>
                      </div>
                    </div>
                    <div
                      className="lg:col-span-6 relative min-h-[340px] lg:border-l-2"
                      style={{ borderColor: theme.palette.ink }}
                    >
                      <div className="absolute inset-0">
                        <SafeImage
                          src={block.imageUrl}
                          alt={block.heading}
                          className="object-cover"
                          priority
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          }

          // Default 'split' (Nordic Linen) & 'arched-split' (Botanical Conservatory)
          const isArched = theme.geometry.heroLayout === 'arched-split';
          return (
            <section key={block.id} className="py-14 lg:py-20">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                    <h1
                      className="text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-tight leading-[1.1]"
                      style={{
                        fontFamily: theme.displayFontVar,
                        color: theme.palette.ink,
                        textWrap: 'balance',
                      }}
                    >
                      {block.heading}
                    </h1>
                    {block.subheading && (
                      <p
                        className="text-base sm:text-lg leading-relaxed max-w-xl"
                        style={{ color: theme.palette.muted }}
                      >
                        {block.subheading}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      {block.ctaLabel && (
                        <Link
                          href={block.ctaHref || '/booking'}
                          className={`inline-flex items-center px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${theme.geometry.buttonClass}`}
                          style={{
                            backgroundColor: theme.palette.accent,
                            color: theme.palette.accentInk,
                          }}
                        >
                          {block.ctaLabel}
                        </Link>
                      )}
                      <Link
                        href="/pricing"
                        className={`inline-flex items-center px-5 py-3 text-sm font-medium border ${theme.geometry.buttonClass}`}
                        style={{
                          borderColor: theme.palette.border,
                          color: theme.palette.ink,
                        }}
                      >
                        View Packages
                      </Link>
                    </div>
                    <div
                      className="pt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium"
                      style={{ color: theme.palette.muted }}
                    >
                      <span>{settings.address}</span>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap">
                        <span aria-hidden="true">·</span>
                        <span>10% Multi-Dog Household Discount</span>
                      </span>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap">
                        <span aria-hidden="true">·</span>
                        <span>Online Rescheduling</span>
                      </span>
                    </div>
                  </div>
                  <div className="lg:col-span-6">
                    <div
                      className={`relative overflow-hidden h-[360px] lg:h-full min-h-[360px] ${
                        isArched ? 'rounded-t-full rounded-b-xl border' : theme.geometry.cardClass
                      }`}
                      style={{ borderColor: theme.palette.border }}
                    >
                      <div className="absolute inset-0">
                        <SafeImage
                          src={block.imageUrl}
                          alt={block.heading}
                          className="object-cover"
                          priority
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (block.type === 'feature_grid') {
          return (
            <section
              key={block.id}
              className="py-16"
              style={{
                backgroundColor: theme.palette.surfaceAlt,
                borderTop: `1px solid ${theme.palette.border}`,
                borderBottom: `1px solid ${theme.palette.border}`,
              }}
            >
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="max-w-2xl space-y-3">
                  <h2
                    className="text-2xl sm:text-3xl font-semibold tracking-tight"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    {block.heading}
                  </h2>
                  {block.subheading && (
                    <p className="text-base" style={{ color: theme.palette.muted }}>
                      {block.subheading}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {(block.items ?? []).map((item, idx) => (
                    <div
                      key={`${block.id}-${idx}`}
                      className={`p-6 space-y-3 ${theme.geometry.cardClass}`}
                      style={{
                        backgroundColor: theme.palette.surface,
                        borderColor: theme.palette.border,
                      }}
                    >
                      {item.meta && (
                        <p className="text-xs font-medium" style={{ color: theme.palette.muted }}>
                          {item.meta}
                        </p>
                      )}
                      <h3
                        className="text-lg font-semibold"
                        style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                      >
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        if (block.type === 'pricing_showcase') {
          return (
            <section key={block.id} className="py-16 lg:py-20">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                  <div className="max-w-2xl space-y-2">
                    <h2
                      className="text-2xl sm:text-3xl font-semibold tracking-tight"
                      style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                    >
                      {block.heading}
                    </h2>
                    {block.subheading && (
                      <p className="text-base" style={{ color: theme.palette.muted }}>
                        {block.subheading}
                      </p>
                    )}
                  </div>

                  {/* Interactive Breed Size Switcher */}
                  <div
                    role="group"
                    aria-label="Dog Size Tier"
                    className={`inline-flex flex-wrap items-center gap-1 p-1 border ${theme.geometry.buttonClass}`}
                    style={{
                      backgroundColor: theme.palette.surfaceAlt,
                      borderColor: theme.palette.border,
                    }}
                  >
                    {SIZE_LABELS.map((sz) => {
                      const active = selectedSize === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => setSelectedSize(sz.id)}
                          className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.geometry.buttonClass}`}
                          style={{
                            backgroundColor: active ? theme.palette.accent : 'transparent',
                            color: active ? theme.palette.accentInk : theme.palette.muted,
                          }}
                        >
                          {sz.label} · {sz.weight}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {packages.map((svc) => {
                    const price = getServicePriceForSize(svc, selectedSize);
                    return (
                      <article
                        key={svc.id}
                        className={`flex flex-col justify-between p-6 space-y-6 ${theme.geometry.cardClass}`}
                        style={{
                          backgroundColor: theme.palette.surface,
                          borderColor: svc.popular ? theme.palette.accent : theme.palette.border,
                        }}
                      >
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2 text-xs" style={{ color: theme.palette.muted }}>
                            <span>{svc.durationMinutes} min</span>
                            {svc.popular && (
                              <span className="font-semibold" style={{ color: theme.palette.accent }}>
                                Most Booked
                              </span>
                            )}
                          </div>
                          <h3
                            className="text-xl font-semibold"
                            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                          >
                            {svc.name}
                          </h3>
                          <p className="text-3xl font-bold tabular-nums" style={{ color: theme.palette.ink }}>
                            {formatCurrencyCents(price, settings.currency)}
                          </p>
                          <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                            {svc.description}
                          </p>
                          <ul className="space-y-2 pt-2 text-xs" style={{ color: theme.palette.muted }}>
                            {svc.features.map((feat, i) => (
                              <li key={i}>• {feat}</li>
                            ))}
                          </ul>
                        </div>

                        <Link
                          href={`/booking?service=${svc.id}&size=${selectedSize}`}
                          className={`block w-full text-center py-2.5 px-4 text-sm font-semibold transition-opacity hover:opacity-90 ${theme.geometry.buttonClass}`}
                          style={{
                            backgroundColor: svc.popular
                              ? theme.palette.accent
                              : theme.palette.surfaceAlt,
                            color: svc.popular ? theme.palette.accentInk : theme.palette.ink,
                          }}
                        >
                          Select Package
                        </Link>
                      </article>
                    );
                  })}
                </div>

                {block.ctaLabel && (
                  <div className="pt-2">
                    <Link
                      href={block.ctaHref || '/pricing'}
                      className="text-sm font-semibold underline underline-offset-4"
                      style={{ color: theme.palette.ink }}
                    >
                      {block.ctaLabel} →
                    </Link>
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (block.type === 'split_story') {
          return (
            <section key={block.id} className="py-16">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                  <div className="lg:col-span-6">
                    <div
                      className={`relative overflow-hidden h-[360px] lg:h-full min-h-[360px] ${theme.geometry.cardClass}`}
                      style={{ borderColor: theme.palette.border }}
                    >
                      <div className="absolute inset-0">
                        <SafeImage
                          src={block.imageUrl}
                          alt={block.heading}
                          className="object-cover"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                    {block.subheading && (
                      <p className="text-sm font-medium" style={{ color: theme.palette.muted }}>
                        {block.subheading}
                      </p>
                    )}
                    <h2
                      className="text-3xl sm:text-4xl font-semibold tracking-tight"
                      style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                    >
                      {block.heading}
                    </h2>
                    {block.body && (
                      <p className="text-base leading-relaxed" style={{ color: theme.palette.muted }}>
                        {block.body}
                      </p>
                    )}
                    {block.ctaLabel && (
                      <div className="pt-2">
                        <Link
                          href={block.ctaHref || '/booking'}
                          className={`inline-flex items-center px-6 py-3 text-sm font-semibold ${theme.geometry.buttonClass}`}
                          style={{
                            backgroundColor: theme.palette.accent,
                            color: theme.palette.accentInk,
                          }}
                        >
                          {block.ctaLabel}
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (block.type === 'testimonials') {
          return (
            <section
              key={block.id}
              className="py-16"
              style={{
                backgroundColor: theme.palette.surfaceAlt,
                borderTop: `1px solid ${theme.palette.border}`,
              }}
            >
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="max-w-2xl space-y-2">
                  <h2
                    className="text-2xl sm:text-3xl font-semibold tracking-tight"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    {block.heading}
                  </h2>
                  {block.subheading && (
                    <p className="text-base" style={{ color: theme.palette.muted }}>
                      {block.subheading}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {(block.items ?? []).map((item, idx) => (
                    <blockquote
                      key={`${block.id}-t-${idx}`}
                      className={`p-6 flex flex-col justify-between gap-5 ${theme.geometry.cardClass}`}
                      style={{
                        backgroundColor: theme.palette.surface,
                        borderColor: theme.palette.border,
                      }}
                    >
                      <p className="text-sm leading-relaxed" style={{ color: theme.palette.ink }}>
                        “{item.description}”
                      </p>
                      <footer className="space-y-1">
                        <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                          {item.title}
                        </p>
                        {item.meta && (
                          <p className="text-xs" style={{ color: theme.palette.muted }}>
                            {item.meta}
                          </p>
                        )}
                      </footer>
                    </blockquote>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        if (block.type === 'faq_list') {
          return (
            <section key={block.id} className="py-16">
              <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
                <div className="space-y-2">
                  <h1
                    className="text-3xl sm:text-4xl font-semibold tracking-tight"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    {block.heading}
                  </h1>
                  {block.subheading && (
                    <p className="text-base" style={{ color: theme.palette.muted }}>
                      {block.subheading}
                    </p>
                  )}
                </div>

                <div className="divide-y" style={{ borderColor: theme.palette.border }}>
                  {(block.items ?? []).map((item, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div
                        key={`${block.id}-faq-${idx}`}
                        className="py-4"
                        style={{ borderColor: theme.palette.border }}
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="w-full flex items-center justify-between gap-4 text-left py-2 font-semibold text-base"
                          style={{ color: theme.palette.ink }}
                        >
                          <span>{item.title}</span>
                          {isOpen ? (
                            <ChevronUp className="w-5 h-5 shrink-0" />
                          ) : (
                            <ChevronDown className="w-5 h-5 shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <p
                            className="pt-2 pb-3 text-sm leading-relaxed"
                            style={{ color: theme.palette.muted }}
                          >
                            {item.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        }

        if (block.type === 'legal_prose') {
          return (
            <section key={block.id} className="py-16">
              <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6">
                <div className="space-y-2 pb-4" style={{ borderBottom: `1px solid ${theme.palette.border}` }}>
                  <h1
                    className="text-3xl sm:text-4xl font-semibold tracking-tight"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    {block.heading}
                  </h1>
                  {block.subheading && (
                    <p className="text-sm" style={{ color: theme.palette.muted }}>
                      {block.subheading}
                    </p>
                  )}
                </div>
                <div className="space-y-4 text-base leading-relaxed whitespace-pre-line" style={{ color: theme.palette.muted }}>
                  {block.body}
                </div>
              </div>
            </section>
          );
        }

        if (block.type === 'cta_banner') {
          return (
            <section key={block.id} className="py-16">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div
                  className={`p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 ${theme.geometry.cardClass}`}
                  style={{
                    backgroundColor: theme.palette.surface,
                    borderColor: theme.palette.border,
                  }}
                >
                  <div className="max-w-2xl space-y-2">
                    <h2
                      className="text-2xl sm:text-3xl font-semibold tracking-tight"
                      style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                    >
                      {block.heading}
                    </h2>
                    {block.subheading && (
                      <p className="text-base" style={{ color: theme.palette.muted }}>
                        {block.subheading}
                      </p>
                    )}
                  </div>
                  {block.ctaLabel && (
                    <Link
                      href={block.ctaHref || '/booking'}
                      className={`inline-flex items-center px-6 py-3.5 text-sm font-semibold whitespace-nowrap shrink-0 ${theme.geometry.buttonClass}`}
                      style={{
                        backgroundColor: theme.palette.accent,
                        color: theme.palette.accentInk,
                      }}
                    >
                      {block.ctaLabel}
                    </Link>
                  )}
                </div>
              </div>
            </section>
          );
        }

        return null;
      })}
    </div>
  );
}
