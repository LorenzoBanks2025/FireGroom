'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { THEMES } from '../../lib/themes.ts';
import type { PublicSiteSettings } from '../../lib/types.ts';

const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/blog', label: 'Blog' },
  { href: '/faq', label: 'FAQ' },
];

/** Small client island: active link, mobile drawer and analytics page views. */
export default function PublicHeader({ settings }: { settings: PublicSiteSettings }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];

  // Analytics integration hook (GA4 & Meta Pixel) when enabled in CMS
  useEffect(() => {
    const win = window as Window & {
      dataLayer?: unknown[];
      fbq?: (...args: unknown[]) => void;
    };
    if (settings.analyticsConfig.gaEnabled && settings.analyticsConfig.gaMeasurementId) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({
        event: 'page_view',
        page_path: pathname,
        measurement_id: settings.analyticsConfig.gaMeasurementId,
      });
    }
    if (
      settings.analyticsConfig.fbPixelEnabled &&
      settings.analyticsConfig.fbPixelId &&
      settings.analyticsConfig.trackPageView
    ) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({
        event: 'fb_page_view',
        pixel_id: settings.analyticsConfig.fbPixelId,
        page_path: pathname,
      });
    }
  }, [pathname, settings.analyticsConfig]);

  const navLinkClass =
    theme.geometry.navStyle === 'press-rules' || theme.geometry.navStyle === 'neon-rule'
      ? 'uppercase text-[11px] font-bold tracking-[0.18em]'
      : theme.geometry.navStyle === 'sunset-pill'
        ? 'font-bold'
        : '';
  const ctaRadius =
    theme.geometry.navStyle === 'sunset-pill'
      ? 'rounded-full px-6'
      : theme.geometry.buttonClass;

  return (
    <header
      className="sticky top-0 z-40 w-full backdrop-blur-md"
      style={{
        backgroundColor: theme.style.header.background,
        borderBottom: theme.style.header.borderBottom,
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (single line, no descriptor/pill) */}
        <Link
          href="/"
          className={`text-xl whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 ${theme.style.heading}`}
          style={{
            fontFamily: theme.displayFontVar,
            color: theme.palette.ink,
          }}
        >
          {settings.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logoUrl}
              alt={settings.businessName}
              className="h-8 w-auto"
            />
          ) : (
            settings.businessName
          )}
        </Link>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:underline underline-offset-4 ${navLinkClass}`}
                style={{
                  color: active ? theme.palette.ink : theme.palette.muted,
                  textDecoration: active ? 'underline' : 'none',
                  textUnderlineOffset: '6px',
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/booking"
            className={`hidden md:inline-flex items-center justify-center px-5 py-2.5 text-sm whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 ${ctaRadius} ${theme.style.button}`}
            style={{
              backgroundColor: theme.palette.accent,
              color: theme.palette.accentInk,
            }}
          >
            Book Now
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`md:hidden inline-flex items-center justify-center w-11 h-11 ${theme.geometry.buttonClass}`}
            style={{
              border: `1px solid ${theme.palette.border}`,
              color: theme.palette.ink,
            }}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="md:hidden px-4 pb-5 pt-2 space-y-2"
          style={{
            backgroundColor: theme.palette.surface,
            borderBottom: `1px solid ${theme.palette.border}`,
          }}
        >
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block py-2.5 text-base font-medium"
              style={{ color: theme.palette.ink }}
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2">
            <Link
              href="/booking"
              onClick={() => setMobileOpen(false)}
              className={`block w-full text-center py-3 px-4 text-sm ${ctaRadius} ${theme.style.button}`}
              style={{
                backgroundColor: theme.palette.accent,
                color: theme.palette.accentInk,
              }}
            >
              Book Appointment
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
