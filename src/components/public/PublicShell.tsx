'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { THEMES } from '../../lib/themes.ts';
import type { SiteSettingsData } from '../../lib/types.ts';

interface PublicShellProps {
  settings: SiteSettingsData;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/blog', label: 'Blog' },
  { href: '/faq', label: 'FAQ' },
];

export default function PublicShell({ settings, children }: PublicShellProps) {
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

  const headerBorderStyle =
    theme.geometry.navStyle === 'swiss-border'
      ? `2px solid ${theme.palette.ink}`
      : `1px solid ${theme.palette.border}`;

  return (
    <div
      data-theme={theme.id}
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: theme.palette.canvas,
        color: theme.palette.ink,
        fontFamily: theme.bodyFontVar,
      }}
    >
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header
        className="sticky top-0 z-40 w-full backdrop-blur-md"
        style={{
          backgroundColor: theme.isDark
            ? 'rgba(11, 12, 14, 0.92)'
            : 'rgba(255, 255, 255, 0.92)',
          borderBottom: headerBorderStyle,
        }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark (single line, no descriptor/pill) */}
          <Link
            href="/"
            className="text-xl font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
            style={{
              fontFamily: theme.displayFontVar,
              color: theme.palette.ink,
            }}
          >
            {settings.businessName}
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
                  className="whitespace-nowrap shrink-0 py-1 transition-colors hover:underline underline-offset-4"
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
              className={`hidden md:inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 ${theme.geometry.buttonClass}`}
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
                className={`block w-full text-center py-3 px-4 text-sm font-semibold ${theme.geometry.buttonClass}`}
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

      <main className="flex-1">{children}</main>

      {/* Quiet Footer */}
      <footer
        className="w-full py-12"
        style={{
          backgroundColor: theme.palette.surfaceAlt,
          borderTop: `1px solid ${theme.palette.border}`,
        }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10">
            <div className="md:col-span-2 space-y-3">
              <p
                className="text-xl font-bold"
                style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
              >
                {settings.businessName}
              </p>
              <p className="text-sm max-w-md leading-relaxed" style={{ color: theme.palette.muted }}>
                {settings.tagline}
              </p>
              <p className="text-sm" style={{ color: theme.palette.muted }}>
                {settings.address} · {settings.phone} · {settings.email}
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                Client Portal
              </p>
              <ul className="space-y-2 text-sm" style={{ color: theme.palette.muted }}>
                <li>
                  <Link href="/booking" className="hover:underline">
                    Book Appointment
                  </Link>
                </li>
                <li>
                  <Link href="/booking?tab=manage" className="hover:underline">
                    Reschedule or Cancel
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:underline">
                    Pricing Packages
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="hover:underline">
                    Grooming FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                Studio & Legal
              </p>
              <ul className="space-y-2 text-sm" style={{ color: theme.palette.muted }}>
                <li>
                  <Link href="/about" className="hover:underline">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="hover:underline">
                    Coat Care Journal
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:underline">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:underline">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/admin" className="font-medium hover:underline" style={{ color: theme.palette.ink }}>
                    Studio Admin Console
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div
            className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs"
            style={{
              borderTop: `1px solid ${theme.palette.border}`,
              color: theme.palette.muted,
            }}
          >
            <span>
              © {new Date().getFullYear()} {settings.businessName}. All rights reserved.
            </span>
            <span>Theme: {theme.name}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
