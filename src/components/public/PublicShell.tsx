import React from 'react';
import Link from 'next/link';
import { THEMES } from '../../lib/themes.ts';
import type { PublicSiteSettings } from '../../lib/types.ts';
import PublicHeader from './PublicHeader.tsx';

interface PublicShellProps {
  settings: PublicSiteSettings;
  children: React.ReactNode;
}

/** Server shell: header island, page body, quiet footer. */
export default function PublicShell({ settings, children }: PublicShellProps) {
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];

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
      <PublicHeader settings={settings} />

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
            <span>Booked online · Confirmed by SMS</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
