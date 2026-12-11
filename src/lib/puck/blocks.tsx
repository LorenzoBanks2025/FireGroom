'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import {
  formatCurrencyCents,
  getServicePriceForSize,
} from '../booking-logic.ts';
import type { DogSize } from '../types.ts';
import { useStudio } from './studio-context.tsx';

/* ------------------------------------------------------------------ */
/* Shared primitives                                                   */
/* ------------------------------------------------------------------ */

export function SafeImage({
  src,
  alt,
  className,
  priority = false,
}: {
  src?: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-neutral-200/60 text-neutral-600 text-sm font-medium w-full h-full ${
          className ?? ''
        }`}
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
      />
    </div>
  );
}

/** Decorative background pattern driven by the active theme. */
export function Motif({ className = '' }: { className?: string }) {
  const { theme } = useStudio();
  const { motif } = theme.style;

  if (motif === 'none') return null;

  const patterns: Record<string, React.CSSProperties> = {
    grid: {
      backgroundImage: `linear-gradient(to right, ${theme.palette.border} 1px, transparent 1px), linear-gradient(to bottom, ${theme.palette.border} 1px, transparent 1px)`,
      backgroundSize: '48px 48px',
      opacity: 0.5,
    },
    dots: {
      backgroundImage: `radial-gradient(${theme.palette.border} 1.4px, transparent 1.4px)`,
      backgroundSize: '22px 22px',
      opacity: 0.8,
    },
    stripes: {
      backgroundImage: `repeating-linear-gradient(45deg, ${theme.palette.accent} 0, ${theme.palette.accent} 1px, transparent 1px, transparent 14px)`,
      opacity: 0.12,
    },
    noise: {
      backgroundImage: `radial-gradient(${theme.palette.muted} 0.8px, transparent 0.8px)`,
      backgroundSize: '6px 6px',
      opacity: 0.18,
    },
    rules: {
      backgroundImage: `linear-gradient(to bottom, ${theme.palette.ink} 1px, transparent 1px)`,
      backgroundSize: '100% 140px',
      opacity: 0.08,
    },
    blobs: {
      backgroundImage: `radial-gradient(circle at 18% 20%, ${theme.palette.accent} 0, transparent 42%), radial-gradient(circle at 82% 78%, ${theme.palette.accent} 0, transparent 46%)`,
      opacity: 0.14,
    },
  };

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={patterns[motif]}
    />
  );
}

export function Kicker({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { theme } = useStudio();
  return (
    <p className={`${theme.style.eyebrow} ${className}`}>{children}</p>
  );
}

export function CtaLink({
  href,
  children,
  variant = 'primary',
  className = '',
}: {
  href: string;
  children: React.ReactNode;
  variant?: 'primary' | 'quiet';
  className?: string;
}) {
  const { theme } = useStudio();
  const tone =
    variant === 'primary'
      ? theme.style.button
      : `${theme.style.buttonAlt}`;
  const palette =
    variant === 'primary'
      ? { backgroundColor: theme.palette.accent, color: theme.palette.accentInk }
      : { borderColor: theme.palette.border, color: theme.palette.ink };

  return (
    <Link
      href={href || '/booking'}
      className={`inline-flex items-center justify-center gap-2 px-6 py-3 text-sm transition-all hover:opacity-95 ${theme.geometry.buttonClass} ${tone} ${className}`}
      style={palette}
    >
      {children}
    </Link>
  );
}

export function SectionHeading({
  heading,
  subheading,
  eyebrow,
  align = 'left',
}: {
  heading: string;
  subheading?: string;
  eyebrow?: string;
  align?: 'left' | 'center';
}) {
  const { theme } = useStudio();
  return (
    <div
      className={`max-w-2xl space-y-3 ${align === 'center' ? 'mx-auto text-center' : ''}`}
    >
      {eyebrow && <Kicker>{eyebrow}</Kicker>}
      <h2
        className={`text-2xl sm:text-3xl ${theme.style.heading}`}
        style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
      >
        {heading}
      </h2>
      {subheading && (
        <p className={theme.style.lead} style={{ color: theme.palette.muted }}>
          {subheading}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hero                                                               */
/* ------------------------------------------------------------------ */

export interface HeroProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
  imageAlt: string;
  highlight: string;
}

export function Hero({
  eyebrow,
  heading,
  subheading,
  ctaLabel,
  ctaHref,
  imageUrl,
  imageAlt,
  highlight,
}: HeroProps) {
  const { settings, theme } = useStudio();
  const alt = imageAlt || heading;
  const { heroLayout } = theme.geometry;

  /* Neon poster ------------------------------------------------------ */
  if (heroLayout === 'poster') {
    return (
      <section className={`relative overflow-hidden ${theme.style.section}`}>
        <Motif className="opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-24 w-[420px] h-[420px] rounded-full blur-3xl"
          style={{ backgroundColor: theme.palette.accent, opacity: 0.18 }}
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 ${theme.style.badge}`}
              style={{ color: theme.palette.accent, borderColor: theme.palette.accent }}
            >
              <Sparkles className="w-3 h-3" />
              {eyebrow || 'Live booking · Portland'}
            </span>
            <h1
              className={`text-5xl sm:text-7xl lg:text-8xl ${theme.style.heroTitle}`}
              style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
            >
              {heading}
            </h1>
            {highlight && (
              <p
                className="text-2xl sm:text-3xl font-black uppercase"
                style={{ color: theme.palette.accent }}
              >
                {highlight}
              </p>
            )}
            <p
              className={`${theme.style.lead} max-w-xl`}
              style={{ color: theme.palette.muted }}
            >
              {subheading}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
              <CtaLink href="/pricing" variant="quiet">
                Compare rates
              </CtaLink>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div
              className={`relative aspect-[4/5] overflow-hidden ${theme.style.image}`}
            >
              <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* Desert bubble split ---------------------------------------------- */
  if (heroLayout === 'bubble-split') {
    return (
      <section className={`relative overflow-hidden ${theme.style.section}`}>
        <Motif />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <Kicker>{eyebrow || 'Playful, patient, pup-first'}</Kicker>
            <div
              className="relative p-7 sm:p-9"
              style={{
                backgroundColor: theme.style.accentSoft,
                borderRadius: '36px',
              }}
            >
              <h1
                className={`text-4xl sm:text-6xl ${theme.style.heroTitle}`}
                style={{
                  fontFamily: theme.displayFontVar,
                  color: theme.palette.ink,
                }}
              >
                {heading}
              </h1>
            </div>
            <p
              className={`${theme.style.lead} max-w-xl`}
              style={{ color: theme.palette.muted }}
            >
              {subheading}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
              <CtaLink href="/pricing" variant="quiet">
                See packages
              </CtaLink>
            </div>
          </div>
          <div className="lg:col-span-6 relative">
            <div
              className={`relative aspect-[5/4] overflow-hidden ${theme.style.image}`}
            >
              <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
            </div>
            <span
              className="absolute -bottom-5 -left-4 px-4 py-3 text-xs font-extrabold shadow-lg"
              style={{
                backgroundColor: theme.palette.accent,
                color: theme.palette.accentInk,
                borderRadius: '999px',
              }}
            >
              {highlight || '10% multi-dog discount'}
            </span>
          </div>
        </div>
      </section>
    );
  }

  /* Newsprint columns ------------------------------------------------ */
  if (heroLayout === 'press-columns') {
    return (
      <section className={`relative ${theme.style.section}`}>
        <Motif />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-7">
          <div
            className="flex flex-wrap items-center justify-between gap-3 pb-3 text-[11px] font-bold uppercase tracking-[0.28em]"
            style={{
              color: theme.palette.muted,
              borderBottom: `1px solid ${theme.palette.ink}`,
            }}
          >
            <span>{eyebrow || 'The Grooming Gazette'}</span>
            <span>Portland Edition · Est. 2021</span>
          </div>

          <h1
            className={`text-5xl sm:text-7xl lg:text-8xl ${theme.style.heroTitle}`}
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            {heading}
          </h1>

          <div
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4"
            style={{ borderTop: `2px solid ${theme.palette.ink}` }}
          >
            <div className="lg:col-span-4 space-y-4">
              <p
                className={`${theme.style.lead} first-letter:float-left first-letter:mr-2 first-letter:text-6xl first-letter:leading-none first-letter:font-normal`}
                style={{
                  color: theme.palette.ink,
                  fontFamily: theme.accentFontVar ?? theme.bodyFontVar,
                }}
              >
                {subheading}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
              </div>
            </div>
            <div className="lg:col-span-5">
              <div
                className={`relative aspect-[4/3] overflow-hidden ${theme.style.image}`}
              >
                <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
              </div>
              <p
                className="mt-2 text-[11px] italic"
                style={{ color: theme.palette.muted }}
              >
                {highlight || 'Inside the studio: calm, one dog at a time.'}
              </p>
            </div>
            <div className="lg:col-span-3 space-y-3">
              <p
                className="text-lg font-bold uppercase"
                style={{ color: theme.palette.accent }}
              >
                Studio notes
              </p>
              <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                {settings.address}
              </p>
              <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                Multi-dog visits save 10%. Reschedule online any time before the
                cancellation window.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* Editorial overlay ------------------------------------------------ */
  if (heroLayout === 'editorial-overlay') {
    return (
      <section className={`relative overflow-hidden ${theme.style.section}`}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className="relative min-h-[520px] flex items-end overflow-hidden border"
            style={{ borderColor: theme.palette.border }}
          >
            <div className="absolute inset-0">
              <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/65 to-black/25" />
            <div className="relative z-10 p-8 sm:p-14 max-w-3xl space-y-5">
              <Kicker>{eyebrow || 'By appointment only'}</Kicker>
              <h1
                className={`text-4xl sm:text-6xl lg:text-7xl text-white ${theme.style.heroTitle}`}
                style={{ fontFamily: theme.displayFontVar }}
              >
                {heading}
              </h1>
              {subheading && (
                <p className="text-base sm:text-lg text-neutral-200 leading-relaxed max-w-2xl">
                  {subheading}
                </p>
              )}
              {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* Centered frame --------------------------------------------------- */
  if (heroLayout === 'centered-frame') {
    return (
      <section className={`relative overflow-hidden ${theme.style.section}`}>
        <Motif />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10 text-center">
          <div className="mx-auto max-w-3xl space-y-5">
            <div className="flex justify-center">
              <Kicker>{eyebrow || 'Sunlit studio · open 6 days'}</Kicker>
            </div>
            <h1
              className={`text-4xl sm:text-6xl ${theme.style.heroTitle}`}
              style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
            >
              {heading}
            </h1>
            {subheading && (
              <p
                className={`${theme.style.lead} max-w-2xl mx-auto`}
                style={{ color: theme.palette.muted }}
              >
                {subheading}
              </p>
            )}
            {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
          </div>
          <div
            className={`relative overflow-hidden aspect-[16/9] max-h-[520px] w-full ${theme.style.image}`}
            style={{ borderColor: theme.palette.border }}
          >
            <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
          </div>
        </div>
      </section>
    );
  }

  /* Swiss grid ------------------------------------------------------- */
  if (heroLayout === 'swiss-grid') {
    return (
      <section
        className={theme.style.section}
        style={{ borderBottom: `2px solid ${theme.palette.ink}` }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className="grid grid-cols-1 lg:grid-cols-12 items-stretch"
            style={{ border: `2px solid ${theme.palette.ink}` }}
          >
            <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <Kicker>{eyebrow || 'Studio no. 04'}</Kicker>
                <h1
                  className={`text-4xl sm:text-6xl ${theme.style.heroTitle}`}
                  style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                >
                  {heading}
                </h1>
                {subheading && (
                  <p
                    className={`${theme.style.lead} max-w-xl`}
                    style={{ color: theme.palette.muted }}
                  >
                    {subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
                <CtaLink href="/pricing" variant="quiet">
                  Compare rates
                </CtaLink>
              </div>
            </div>
            <div
              className="lg:col-span-6 relative min-h-[340px] lg:border-l-2"
              style={{ borderColor: theme.palette.ink }}
            >
              <div className="absolute inset-0">
                <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* Arched split (botanical) ----------------------------------------- */
  if (heroLayout === 'arched-split') {
    return (
      <section className={`relative overflow-hidden ${theme.style.section}`}>
        <Motif />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <Kicker>{eyebrow || 'Apothecary grooming'}</Kicker>
              <h1
                className={`text-4xl sm:text-5xl lg:text-6xl ${theme.style.heroTitle}`}
                style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
              >
                {heading}
              </h1>
              {subheading && (
                <p
                  className={`${theme.style.lead} max-w-xl`}
                  style={{ color: theme.palette.muted }}
                >
                  {subheading}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
                <CtaLink href="/pricing" variant="quiet">
                  View packages
                </CtaLink>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div
                className={`relative overflow-hidden h-[420px] lg:h-[560px] ${theme.style.image}`}
                style={{ borderColor: theme.palette.border }}
              >
                <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* Nordic split (default) ------------------------------------------- */
  return (
    <section className={`relative overflow-hidden ${theme.style.section}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <Kicker>{eyebrow || 'Calm canine grooming'}</Kicker>
            <h1
              className={`text-4xl sm:text-5xl lg:text-6xl ${theme.style.heroTitle}`}
              style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
            >
              {heading}
            </h1>
            {subheading && (
              <p
                className={`${theme.style.lead} max-w-xl`}
                style={{ color: theme.palette.muted }}
              >
                {subheading}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-4 pt-1">
              {ctaLabel && <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>}
              <CtaLink href="/pricing" variant="quiet">
                View packages
              </CtaLink>
            </div>
            <div
              className="pt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium"
              style={{ color: theme.palette.muted }}
            >
              <span>{settings.address}</span>
              <span aria-hidden="true">·</span>
              <span>{highlight || '10% multi-dog discount'}</span>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div
              className={`relative overflow-hidden h-[380px] lg:h-full min-h-[380px] ${theme.style.image}`}
              style={{ borderColor: theme.palette.border }}
            >
              <div className="absolute inset-0">
                <SafeImage src={imageUrl} alt={alt} className="object-cover" priority />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Feature grid                                                       */
/* ------------------------------------------------------------------ */

export interface FeatureItem {
  title: string;
  description: string;
  meta: string;
}

export interface FeatureGridProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  items: FeatureItem[];
}

export function FeatureGrid({
  eyebrow,
  heading,
  subheading,
  items,
}: FeatureGridProps) {
  const { theme } = useStudio();

  return (
    <section
      className={`relative overflow-hidden ${theme.style.section}`}
      style={{
        backgroundColor: theme.style.sectionAlt,
        borderTop: `1px solid ${theme.palette.border}`,
        borderBottom: `1px solid ${theme.palette.border}`,
      }}
    >
      <Motif />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((item, idx) => (
            <div
              key={`${item.title}-${idx}`}
              className={`p-6 space-y-3 ${theme.geometry.cardClass} ${theme.style.card}`}
              style={{
                backgroundColor: theme.palette.surface,
                borderColor: theme.palette.border,
              }}
            >
              {item.meta && (
                <p className={`${theme.style.eyebrow}`} style={{ color: theme.palette.accent }}>
                  {item.meta}
                </p>
              )}
              <h3
                className={`text-lg ${theme.style.heading}`}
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

/* ------------------------------------------------------------------ */
/* Split story                                                        */
/* ------------------------------------------------------------------ */

export interface SplitStoryProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
  imageAlt: string;
  imageSide: 'left' | 'right';
}

export function SplitStory({
  eyebrow,
  heading,
  subheading,
  body,
  ctaLabel,
  ctaHref,
  imageUrl,
  imageAlt,
  imageSide,
}: SplitStoryProps) {
  const { theme } = useStudio();
  const imageOrder = imageSide === 'right' ? 'lg:order-2' : 'lg:order-1';
  const textOrder = imageSide === 'right' ? 'lg:order-1' : 'lg:order-2';

  return (
    <section className={`relative overflow-hidden ${theme.style.section}`}>
      <Motif />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className={`lg:col-span-6 ${imageOrder}`}>
            <div
              className={`relative overflow-hidden h-[380px] lg:h-[520px] ${theme.style.image}`}
              style={{ borderColor: theme.palette.border }}
            >
              <div className="absolute inset-0">
                <SafeImage src={imageUrl} alt={imageAlt || heading} className="object-cover" />
              </div>
            </div>
          </div>
          <div className={`lg:col-span-6 flex flex-col justify-center space-y-5 ${textOrder}`}>
            {(eyebrow || subheading) && (
              <Kicker>{eyebrow || subheading}</Kicker>
            )}
            <h2
              className={`text-3xl sm:text-4xl ${theme.style.heading}`}
              style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
            >
              {heading}
            </h2>
            {body && (
              <p className={theme.style.lead} style={{ color: theme.palette.muted }}>
                {body}
              </p>
            )}
            {ctaLabel && (
              <div className="pt-2">
                <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Pricing showcase                                                   */
/* ------------------------------------------------------------------ */

export interface PricingShowcaseProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  ctaLabel: string;
  ctaHref: string;
}

const SIZE_LABELS: Array<{ id: DogSize; label: string; weight: string }> = [
  { id: 'small', label: 'Small', weight: 'Under 20 lbs' },
  { id: 'medium', label: 'Medium', weight: '20–45 lbs' },
  { id: 'large', label: 'Large', weight: '46–75 lbs' },
  { id: 'xl', label: 'XL', weight: '76+ lbs' },
];

export function PricingShowcase({
  eyebrow,
  heading,
  subheading,
  ctaLabel,
  ctaHref,
}: PricingShowcaseProps) {
  const { settings, services, theme } = useStudio();
  const [selectedSize, setSelectedSize] = useState<DogSize>('medium');
  const packages = services.filter((s) => s.category === 'package');
  const layout = theme.geometry.pricingLayout;

  const sizeSwitcher = (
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
  );

  if (layout === 'press-table') {
    return (
      <section className={`relative ${theme.style.section}`}>
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />
            {sizeSwitcher}
          </div>
          <div style={{ borderTop: `3px double ${theme.palette.ink}` }}>
            {packages.map((svc) => (
              <div
                key={svc.id}
                className="grid grid-cols-12 items-baseline gap-3 py-4"
                style={{ borderBottom: `1px solid ${theme.palette.ink}` }}
              >
                <div className="col-span-7">
                  <p
                    className={`text-xl uppercase ${theme.style.heading}`}
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    {svc.name}
                  </p>
                  <p className="text-xs" style={{ color: theme.palette.muted }}>
                    {svc.durationMinutes} min · {svc.description}
                  </p>
                </div>
                <div className="col-span-3 text-right">
                  <p
                    className="text-2xl font-normal tabular-nums"
                    style={{ color: theme.palette.ink, fontFamily: theme.displayFontVar }}
                  >
                    {formatCurrencyCents(
                      getServicePriceForSize(svc, selectedSize),
                      settings.currency,
                    )}
                  </p>
                </div>
                <div className="col-span-2 text-right">
                  <Link
                    href={`/booking?service=${svc.id}&size=${selectedSize}`}
                    className={`inline-flex items-center gap-1 px-3 py-2 text-[11px] ${theme.geometry.buttonClass} ${theme.style.button}`}
                    style={{
                      backgroundColor: theme.palette.accent,
                      color: theme.palette.accentInk,
                    }}
                  >
                    Book
                  </Link>
                </div>
              </div>
            ))}
          </div>
          {ctaLabel && (
            <CtaLink href={ctaHref} variant="quiet">
              {ctaLabel}
            </CtaLink>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className={`relative overflow-hidden ${theme.style.section}`}>
      <Motif />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />
          {sizeSwitcher}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {packages.map((svc, idx) => {
            const price = getServicePriceForSize(svc, selectedSize);
            const sticker = layout === 'sticker-cards';
            const neon = layout === 'neon-cards';
            return (
              <article
                key={svc.id}
                className={`flex flex-col justify-between p-6 space-y-6 ${theme.geometry.cardClass} ${theme.style.card} ${
                  sticker ? (idx % 2 === 0 ? 'rotate-[-1.5deg]' : 'rotate-[1.5deg]') : ''
                }`}
                style={{
                  backgroundColor: neon ? theme.palette.surfaceAlt : theme.palette.surface,
                  borderColor: svc.popular ? theme.palette.accent : theme.palette.border,
                }}
              >
                <div className="space-y-4">
                  <div
                    className="flex items-center justify-between gap-2 text-xs"
                    style={{ color: theme.palette.muted }}
                  >
                    <span>{svc.durationMinutes} min</span>
                    {svc.popular && (
                      <span
                        className={`px-2 py-0.5 ${theme.style.badge}`}
                        style={{
                          color: theme.palette.accent,
                          borderColor: theme.palette.accent,
                          backgroundColor: theme.style.accentSoft,
                        }}
                      >
                        Most booked
                      </span>
                    )}
                  </div>
                  <h3
                    className={`text-xl ${theme.style.heading}`}
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    {svc.name}
                  </h3>
                  <p
                    className="text-3xl font-bold tabular-nums"
                    style={{ color: theme.palette.ink }}
                  >
                    {formatCurrencyCents(price, settings.currency)}
                  </p>
                  <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                    {svc.description}
                  </p>
                  <ul className="space-y-2 pt-2 text-xs" style={{ color: theme.palette.muted }}>
                    {svc.features.map((feat, i) => (
                      <li key={i} className="flex gap-2">
                        <span style={{ color: theme.palette.accent }}>▪</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/booking?service=${svc.id}&size=${selectedSize}`}
                  className={`block w-full text-center py-2.5 px-4 text-sm transition-opacity hover:opacity-90 ${theme.geometry.buttonClass} ${theme.style.button}`}
                  style={{
                    backgroundColor: svc.popular
                      ? theme.palette.accent
                      : theme.palette.surfaceAlt,
                    color: svc.popular ? theme.palette.accentInk : theme.palette.ink,
                  }}
                >
                  Select package
                </Link>
              </article>
            );
          })}
        </div>

        {ctaLabel && (
          <Link
            href={ctaHref || '/pricing'}
            className={`inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4 ${theme.style.button}`}
            style={{ color: theme.palette.ink }}
          >
            {ctaLabel}
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Testimonials                                                       */
/* ------------------------------------------------------------------ */

export interface TestimonialItem {
  title: string;
  description: string;
  meta: string;
}

export interface TestimonialsProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  items: TestimonialItem[];
}

export function Testimonials({
  eyebrow,
  heading,
  subheading,
  items,
}: TestimonialsProps) {
  const { theme } = useStudio();

  return (
    <section
      className={`relative overflow-hidden ${theme.style.section}`}
      style={{
        backgroundColor: theme.style.sectionAlt,
        borderTop: `1px solid ${theme.palette.border}`,
      }}
    >
      <Motif />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((item, idx) => (
            <blockquote
              key={`${item.title}-${idx}`}
              className={`relative p-6 flex flex-col justify-between gap-6 ${theme.geometry.cardClass} ${theme.style.card}`}
              style={{
                backgroundColor: theme.palette.surface,
                borderColor: theme.palette.border,
              }}
            >
              <span
                aria-hidden="true"
                className="absolute -top-4 left-5 text-5xl leading-none"
                style={{
                  color: theme.palette.accent,
                  fontFamily: theme.accentFontVar ?? theme.displayFontVar,
                }}
              >
                “
              </span>
              <p
                className={`text-base leading-relaxed pt-4 ${theme.style.quote}`}
                style={{
                  color: theme.palette.ink,
                  fontFamily: theme.accentFontVar ?? theme.bodyFontVar,
                }}
              >
                {item.description}
              </p>
              <footer className="space-y-1 pt-3" style={{ borderTop: `1px solid ${theme.palette.border}` }}>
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

/* ------------------------------------------------------------------ */
/* FAQ                                                                */
/* ------------------------------------------------------------------ */

export interface FaqItem {
  title: string;
  description: string;
}

export interface FaqListProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  items: FaqItem[];
}

export function FaqList({ eyebrow, heading, subheading, items }: FaqListProps) {
  const { theme } = useStudio();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className={`relative ${theme.style.section}`}>
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-2">
          {eyebrow && <Kicker>{eyebrow}</Kicker>}
          <h1
            className={`text-3xl sm:text-4xl ${theme.style.heading}`}
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            {heading}
          </h1>
          {subheading && (
            <p className={theme.style.lead} style={{ color: theme.palette.muted }}>
              {subheading}
            </p>
          )}
        </div>

        <div className="divide-y" style={{ borderColor: theme.palette.border }}>
          {items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={`${item.title}-${idx}`}
                className="py-4"
                style={{ borderColor: theme.palette.border }}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className={`w-full flex items-center justify-between gap-4 text-left py-2 text-base ${theme.style.heading}`}
                  style={{
                    color: theme.palette.ink,
                    fontFamily: theme.displayFontVar,
                  }}
                >
                  <span>{item.title}</span>
                  <span
                    className="inline-flex items-center justify-center w-7 h-7 shrink-0"
                    style={{
                      border: `1px solid ${theme.palette.border}`,
                      color: theme.palette.accent,
                    }}
                  >
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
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

/* ------------------------------------------------------------------ */
/* Legal prose                                                        */
/* ------------------------------------------------------------------ */

export interface LegalProseProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  body: string;
}

export function LegalProse({ eyebrow, heading, subheading, body }: LegalProseProps) {
  const { theme } = useStudio();

  return (
    <section className={`relative ${theme.style.section}`}>
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div
          className="space-y-2 pb-4"
          style={{ borderBottom: `1px solid ${theme.palette.border}` }}
        >
          {eyebrow && <Kicker>{eyebrow}</Kicker>}
          <h1
            className={`text-3xl sm:text-4xl ${theme.style.heading}`}
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            {heading}
          </h1>
          {subheading && (
            <p className="text-sm" style={{ color: theme.palette.muted }}>
              {subheading}
            </p>
          )}
        </div>
        <div
          className="space-y-4 text-base leading-relaxed whitespace-pre-line"
          style={{ color: theme.palette.muted }}
        >
          {body}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* CTA banner                                                         */
/* ------------------------------------------------------------------ */

export interface CtaBannerProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  ctaLabel: string;
  ctaHref: string;
}

export function CtaBanner({
  eyebrow,
  heading,
  subheading,
  ctaLabel,
  ctaHref,
}: CtaBannerProps) {
  const { theme } = useStudio();

  return (
    <section className={`relative ${theme.style.section}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className={`relative overflow-hidden p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 ${theme.geometry.cardClass} ${theme.style.card}`}
          style={{
            backgroundColor: theme.palette.surface,
            borderColor: theme.palette.border,
          }}
        >
          <Motif />
          <div className="relative max-w-2xl space-y-2">
            {eyebrow && <Kicker>{eyebrow}</Kicker>}
            <h2
              className={`text-2xl sm:text-3xl ${theme.style.heading}`}
              style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
            >
              {heading}
            </h2>
            {subheading && (
              <p className={theme.style.lead} style={{ color: theme.palette.muted }}>
                {subheading}
              </p>
            )}
          </div>
          {ctaLabel && (
            <div className="relative shrink-0">
              <CtaLink href={ctaHref}>{ctaLabel}</CtaLink>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
