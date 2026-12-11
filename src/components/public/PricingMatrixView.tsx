'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { THEMES } from '../../lib/themes.ts';
import {
  formatCurrencyCents,
  formatTimeDisplay,
  getServicePriceForSize,
} from '../../lib/booking-logic.ts';
import type { DogSize, ServiceItem, PublicSiteSettings } from '../../lib/types.ts';

interface PricingMatrixViewProps {
  settings: PublicSiteSettings;
  services: ServiceItem[];
}

const SIZES: Array<{ id: DogSize; label: string; range: string }> = [
  { id: 'small', label: 'Small', range: 'Under 20 lbs' },
  { id: 'medium', label: 'Medium', range: '20–45 lbs' },
  { id: 'large', label: 'Large', range: '46–75 lbs' },
  { id: 'xl', label: 'XL', range: '76+ lbs' },
];

export default function PricingMatrixView({
  settings,
  services,
}: PricingMatrixViewProps) {
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];
  const [activeSize, setActiveSize] = useState<DogSize>('medium');

  const packages = services.filter((s) => s.category === 'package');
  const addons = services.filter((s) => s.category === 'addon');

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20 space-y-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <h1
            className="text-4xl sm:text-5xl font-semibold tracking-tight"
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            Transparent Grooming Packages
          </h1>
          <p className="text-base leading-relaxed" style={{ color: theme.palette.muted }}>
            All rates are determined by coat work and dog weight tier—with an automatic 10% discount when booking two or more dogs together.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter by Dog Size"
          className={`inline-flex flex-wrap p-1 gap-1 border ${theme.geometry.buttonClass}`}
          style={{
            backgroundColor: theme.palette.surfaceAlt,
            borderColor: theme.palette.border,
          }}
        >
          {SIZES.map((s) => {
            const selected = activeSize === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSize(s.id)}
                className={`px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${theme.geometry.buttonClass}`}
                style={{
                  backgroundColor: selected ? theme.palette.accent : 'transparent',
                  color: selected ? theme.palette.accentInk : theme.palette.muted,
                }}
              >
                {s.label} ({s.range})
              </button>
            );
          })}
        </div>
      </div>

      {/* Package Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {packages.map((pkg) => (
          <article
            key={pkg.id}
            className={`flex flex-col justify-between p-6 space-y-6 ${theme.geometry.cardClass}`}
            style={{
              backgroundColor: theme.palette.surface,
              borderColor: pkg.popular ? theme.palette.accent : theme.palette.border,
            }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs" style={{ color: theme.palette.muted }}>
                <span>{pkg.durationMinutes} min session</span>
                {pkg.popular && (
                  <span className="font-semibold" style={{ color: theme.palette.accent }}>
                    Popular
                  </span>
                )}
              </div>
              <h2
                className="text-xl font-semibold"
                style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
              >
                {pkg.name}
              </h2>
              <p className="text-3xl font-bold tabular-nums" style={{ color: theme.palette.ink }}>
                {formatCurrencyCents(getServicePriceForSize(pkg, activeSize), settings.currency)}
              </p>
              <p className="text-sm leading-relaxed" style={{ color: theme.palette.muted }}>
                {pkg.description}
              </p>
              <ul className="space-y-1.5 text-xs pt-2" style={{ color: theme.palette.muted }}>
                {pkg.features.map((f, idx) => (
                  <li key={idx}>• {f}</li>
                ))}
              </ul>
            </div>

            <Link
              href={`/booking?service=${pkg.id}&size=${activeSize}`}
              className={`block w-full text-center py-2.5 px-4 text-sm font-semibold ${theme.geometry.buttonClass}`}
              style={{
                backgroundColor: pkg.popular ? theme.palette.accent : theme.palette.surfaceAlt,
                color: pkg.popular ? theme.palette.accentInk : theme.palette.ink,
              }}
            >
              Book This Package
            </Link>
          </article>
        ))}
      </div>

      {/* Complete Rate Comparison Table */}
      <section className="space-y-5">
        <h2
          className="text-2xl font-semibold"
          style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
        >
          Full Weight-Tier Comparison Matrix
        </h2>
        <div
          className={`overflow-x-auto border ${theme.geometry.cardClass}`}
          style={{
            backgroundColor: theme.palette.surface,
            borderColor: theme.palette.border,
          }}
        >
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr style={{ backgroundColor: theme.palette.surfaceAlt, borderBottom: `1px solid ${theme.palette.border}` }}>
                <th className="py-3.5 px-4 font-semibold">Service</th>
                <th className="py-3.5 px-4 font-semibold text-right">Duration</th>
                <th className="py-3.5 px-4 font-semibold text-right">Small (&lt;20 lbs)</th>
                <th className="py-3.5 px-4 font-semibold text-right">Medium (20–45)</th>
                <th className="py-3.5 px-4 font-semibold text-right">Large (46–75)</th>
                <th className="py-3.5 px-4 font-semibold text-right">XL (76+ lbs)</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: theme.palette.border }}>
              {services.map((svc) => (
                <tr key={svc.id} style={{ borderColor: theme.palette.border }}>
                  <td className="py-3.5 px-4">
                    <p className="font-semibold" style={{ color: theme.palette.ink }}>
                      {svc.name}
                    </p>
                    <p className="text-xs" style={{ color: theme.palette.muted }}>
                      {svc.category === 'addon' ? 'Optional Add-On' : 'Full Package'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums" style={{ color: theme.palette.muted }}>
                    {svc.durationMinutes}m
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium tabular-nums">
                    {formatCurrencyCents(svc.priceSmall, settings.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium tabular-nums">
                    {formatCurrencyCents(svc.priceMedium, settings.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium tabular-nums">
                    {formatCurrencyCents(svc.priceLarge, settings.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium tabular-nums">
                    {formatCurrencyCents(svc.priceXl, settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add-ons & Operating Hours */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <h2
            className="text-2xl font-semibold"
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            À La Carte Spa Add-Ons
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {addons.map((addon) => (
              <div
                key={addon.id}
                className={`p-5 space-y-2 border ${theme.geometry.cardClass}`}
                style={{
                  backgroundColor: theme.palette.surface,
                  borderColor: theme.palette.border,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-base" style={{ color: theme.palette.ink }}>
                    {addon.name}
                  </h3>
                  <span className="font-bold text-sm tabular-nums" style={{ color: theme.palette.accent }}>
                    {formatCurrencyCents(getServicePriceForSize(addon, activeSize), settings.currency)}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: theme.palette.muted }}>
                  {addon.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div
          className={`lg:col-span-5 p-6 space-y-4 border ${theme.geometry.cardClass}`}
          style={{
            backgroundColor: theme.palette.surfaceAlt,
            borderColor: theme.palette.border,
          }}
        >
          <h2
            className="text-xl font-semibold"
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            Studio Operating Hours
          </h2>
          <ul className="space-y-2 text-sm">
            {settings.operatingHours.map((oh) => (
              <li
                key={oh.day}
                className="flex items-center justify-between py-1.5 border-b"
                style={{ borderColor: theme.palette.border }}
              >
                <span className="font-medium" style={{ color: theme.palette.ink }}>
                  {oh.label}
                </span>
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
  );
}
