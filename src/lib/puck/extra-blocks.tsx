'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Phone, Mail, Clock } from 'lucide-react';
import { formatTimeDisplay } from '../booking-logic.ts';
import {
  CtaLink,
  Kicker,
  Motif,
  SafeImage,
  SectionHeading,
} from './blocks.tsx';
import { useStudio } from './studio-context.tsx';

/* ------------------------------------------------------------------ */
/* Stats band                                                         */
/* ------------------------------------------------------------------ */

export interface StatItem {
  value: string;
  label: string;
}

export interface StatsProps {
  eyebrow: string;
  heading: string;
  items: StatItem[];
}

export function Stats({ eyebrow, heading, items }: StatsProps) {
  const { theme } = useStudio();
  const isNeon = theme.id === 'neon-lagoon';
  const isPaper = theme.id === 'paper-press';
  const isDesert = theme.id === 'desert-sunset';

  return (
    <section className={`relative overflow-hidden ${theme.style.section}`}>
      <Motif />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {(eyebrow || heading) && (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              {eyebrow && <Kicker>{eyebrow}</Kicker>}
              {heading && (
                <h2
                  className={`text-2xl sm:text-3xl ${theme.style.heading}`}
                  style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                >
                  {heading}
                </h2>
              )}
            </div>
            <span
              className={`hidden sm:inline-flex items-center gap-2 px-3 py-1 ${theme.style.badge}`}
              style={{ color: theme.palette.muted, borderColor: theme.palette.border }}
            >
              Since 2021
            </span>
          </div>
        )}

        <div
          className={`grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden ${theme.geometry.cardClass}`}
          style={{
            backgroundColor: theme.palette.border,
            borderColor: theme.palette.border,
            boxShadow: isNeon
              ? '0 0 60px -24px rgba(184,255,60,0.55)'
              : undefined,
          }}
        >
          {items.map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              className={`p-6 sm:p-8 space-y-2 ${
                isDesert ? 'rounded-2xl' : ''
              }`}
              style={{ backgroundColor: theme.palette.surface }}
            >
              <p
                className={`font-bold tabular-nums ${
                  isPaper ? 'text-5xl uppercase' : 'text-4xl sm:text-5xl'
                } ${isNeon ? 'uppercase' : ''}`}
                style={{
                  fontFamily: theme.displayFontVar,
                  color: isPaper ? theme.palette.accent : theme.palette.ink,
                  letterSpacing: isPaper ? '-0.02em' : undefined,
                }}
              >
                {item.value}
              </p>
              <p
                className={isPaper ? 'text-xs font-bold uppercase tracking-[0.18em]' : 'text-xs'}
                style={{ color: theme.palette.muted }}
              >
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Process steps                                                      */
/* ------------------------------------------------------------------ */

export interface ProcessItem {
  title: string;
  description: string;
  meta: string;
}

export interface ProcessStepsProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  items: ProcessItem[];
}

export function ProcessSteps({
  eyebrow,
  heading,
  subheading,
  items,
}: ProcessStepsProps) {
  const { theme } = useStudio();

  return (
    <section
      className={`relative overflow-hidden ${theme.style.section}`}
      style={{ backgroundColor: theme.style.sectionAlt }}
    >
      <Motif />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {items.map((item, idx) => (
            <div key={`${item.title}-${idx}`} className="relative space-y-3">
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex items-center justify-center w-11 h-11 text-sm font-bold ${theme.geometry.buttonClass}`}
                  style={{
                    backgroundColor: theme.palette.accent,
                    color: theme.palette.accentInk,
                  }}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden lg:block flex-1 h-px"
                  style={{ backgroundColor: theme.palette.border }}
                />
              </div>
              {item.meta && (
                <p className={theme.style.eyebrow} style={{ color: theme.palette.muted }}>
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
/* Team grid                                                          */
/* ------------------------------------------------------------------ */

export interface TeamMember {
  title: string;
  description: string;
  meta: string;
  imageUrl: string;
}

export interface TeamGridProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  items: TeamMember[];
}

export function TeamGrid({ eyebrow, heading, subheading, items }: TeamGridProps) {
  const { theme } = useStudio();

  return (
    <section className={`relative ${theme.style.section}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((member, idx) => (
            <article
              key={`${member.title}-${idx}`}
              className={`overflow-hidden ${theme.geometry.cardClass} ${theme.style.card}`}
              style={{
                backgroundColor: theme.palette.surface,
                borderColor: theme.palette.border,
              }}
            >
              <div className={`relative aspect-[4/5] overflow-hidden ${theme.style.image}`}>
                <SafeImage
                  src={member.imageUrl}
                  alt={member.title}
                  className="object-cover"
                />
              </div>
              <div className="p-5 space-y-1.5">
                <h3
                  className={`text-lg ${theme.style.heading}`}
                  style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                >
                  {member.title}
                </h3>
                {member.meta && (
                  <p className={theme.style.eyebrow} style={{ color: theme.palette.accent }}>
                    {member.meta}
                  </p>
                )}
                <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                  {member.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Gallery                                                            */
/* ------------------------------------------------------------------ */

export interface GalleryItem {
  imageUrl: string;
  title: string;
}

export interface GalleryProps {
  eyebrow: string;
  heading: string;
  subheading: string;
  items: GalleryItem[];
}

export function Gallery({ eyebrow, heading, subheading, items }: GalleryProps) {
  const { theme } = useStudio();
  const isPaper = theme.id === 'paper-press';

  return (
    <section className={`relative overflow-hidden ${theme.style.section}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {items.map((item, idx) => {
            const featured = idx === 0;
            return (
              <figure
                key={`${item.title}-${idx}`}
                className={`relative overflow-hidden ${theme.style.image} ${
                  featured ? 'col-span-2 row-span-2' : ''
                }`}
                style={{ borderColor: theme.palette.border }}
              >
                <div className={`relative ${featured ? 'aspect-square' : 'aspect-[4/5]'}`}>
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>
                {item.title && (
                  <figcaption
                    className={`absolute bottom-0 inset-x-0 px-4 py-3 text-xs ${
                      isPaper ? 'uppercase tracking-[0.16em] font-bold' : ''
                    }`}
                    style={{
                      backgroundColor: isPaper
                        ? theme.palette.surface
                        : 'rgba(0,0,0,0.55)',
                      color: isPaper ? theme.palette.ink : '#FFFFFF',
                      borderTop: isPaper ? `2px solid ${theme.palette.ink}` : undefined,
                    }}
                  >
                    {item.title}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Pull quote                                                         */
/* ------------------------------------------------------------------ */

export interface QuoteProps {
  eyebrow: string;
  quote: string;
  author: string;
  role: string;
}

export function Quote({ eyebrow, quote, author, role }: QuoteProps) {
  const { theme } = useStudio();

  return (
    <section className={`relative overflow-hidden ${theme.style.section}`}>
      <Motif />
      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center space-y-6">
        {eyebrow && <Kicker className="text-center">{eyebrow}</Kicker>}
        <span
          aria-hidden="true"
          className="block text-7xl leading-none"
          style={{
            color: theme.palette.accent,
            fontFamily: theme.accentFontVar ?? theme.displayFontVar,
          }}
        >
          “
        </span>
        <blockquote
          className={`text-2xl sm:text-4xl leading-tight ${theme.style.quote}`}
          style={{
            fontFamily: theme.accentFontVar ?? theme.displayFontVar,
            color: theme.palette.ink,
          }}
        >
          {quote}
        </blockquote>
        <div className="space-y-1 pt-2">
          <p
            className={theme.style.eyebrow}
            style={{ color: theme.palette.ink }}
          >
            {author}
          </p>
          {role && (
            <p className="text-xs" style={{ color: theme.palette.muted }}>
              {role}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Marquee band                                                       */
/* ------------------------------------------------------------------ */

export interface MarqueeProps {
  text: string;
  note: string;
  ctaLabel: string;
  ctaHref: string;
}

export function Marquee({ text, note, ctaLabel, ctaHref }: MarqueeProps) {
  const { theme } = useStudio();

  return (
    <section
      className="relative overflow-hidden py-5"
      style={{
        backgroundColor: theme.palette.accent,
        color: theme.palette.accentInk,
        borderTop: `1px solid ${theme.palette.border}`,
        borderBottom: `1px solid ${theme.palette.border}`,
      }}
    >
      <div className="fg-marquee-track gap-10 whitespace-nowrap">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex items-center gap-10 pr-10">
            {[0, 1, 2, 3].map((n) => (
              <span
                key={n}
                className={`text-sm font-bold uppercase tracking-[0.22em] ${theme.style.heading}`}
                style={{ fontFamily: theme.displayFontVar }}
              >
                {text || 'Book online · Calm handling · Multi-dog visits'}
                <span className="mx-4 opacity-60">✦</span>
              </span>
            ))}
          </div>
        ))}
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-4 flex flex-wrap items-center justify-between gap-3">
        {note && (
          <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-90">
            {note}
          </p>
        )}
        {ctaLabel && (
          <Link
            href={ctaHref || '/booking'}
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] underline underline-offset-4"
            style={{ color: theme.palette.accentInk }}
          >
            {ctaLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Visit info                                                         */
/* ------------------------------------------------------------------ */

export interface VisitInfoProps {
  eyebrow: string;
  heading: string;
  subheading: string;
}

export function VisitInfo({ eyebrow, heading, subheading }: VisitInfoProps) {
  const { settings, theme } = useStudio();

  return (
    <section className={`relative ${theme.style.section}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className={`grid grid-cols-1 lg:grid-cols-2 gap-8 p-7 sm:p-10 ${theme.geometry.cardClass} ${theme.style.card}`}
          style={{
            backgroundColor: theme.palette.surface,
            borderColor: theme.palette.border,
          }}
        >
          <div className="space-y-5">
            <SectionHeading heading={heading} subheading={subheading} eyebrow={eyebrow} />
            <ul className="space-y-3 text-sm" style={{ color: theme.palette.muted }}>
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: theme.palette.accent }} />
                <span>{settings.address}</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-4 h-4 shrink-0" style={{ color: theme.palette.accent }} />
                <a href={`tel:${settings.phone}`} className="hover:underline">
                  {settings.phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-4 h-4 shrink-0" style={{ color: theme.palette.accent }} />
                <a href={`mailto:${settings.email}`} className="hover:underline">
                  {settings.email}
                </a>
              </li>
            </ul>
            <CtaLink href="/booking">Book a visit</CtaLink>
          </div>

          <div
            className={`p-6 ${theme.geometry.cardClass}`}
            style={{ backgroundColor: theme.style.accentSoft }}
          >
            <p
              className={`flex items-center gap-2 text-sm font-semibold ${theme.style.heading}`}
              style={{ color: theme.palette.ink, fontFamily: theme.displayFontVar }}
            >
              <Clock className="w-4 h-4" />
              Studio hours
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {settings.operatingHours.map((oh) => (
                <li
                  key={oh.day}
                  className="flex items-center justify-between py-1.5"
                  style={{ borderBottom: `1px solid ${theme.palette.border}` }}
                >
                  <span style={{ color: theme.palette.ink }}>{oh.label}</span>
                  <span className="tabular-nums" style={{ color: theme.palette.muted }}>
                    {oh.closed
                      ? 'Closed'
                      : `${formatTimeDisplay(oh.open)} – ${formatTimeDisplay(oh.close)}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Badge row                                                          */
/* ------------------------------------------------------------------ */

export interface BadgeItem {
  title: string;
}

export interface BadgeRowProps {
  eyebrow: string;
  heading: string;
  items: BadgeItem[];
}

export function BadgeRow({ eyebrow, heading, items }: BadgeRowProps) {
  const { theme } = useStudio();

  return (
    <section className={`relative ${theme.style.section}`}>
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 text-center space-y-6">
        {eyebrow && <Kicker className="text-center">{eyebrow}</Kicker>}
        {heading && (
          <h2
            className={`text-xl sm:text-2xl ${theme.style.heading}`}
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            {heading}
          </h2>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {items.map((item, idx) => (
            <span
              key={`${item.title}-${idx}`}
              className={`px-4 py-2 text-xs font-semibold ${theme.style.badge}`}
              style={{
                color: theme.palette.ink,
                borderColor: theme.palette.border,
                backgroundColor: theme.palette.surface,
              }}
            >
              {item.title}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
