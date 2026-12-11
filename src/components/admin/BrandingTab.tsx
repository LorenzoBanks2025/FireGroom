'use client';

import React, { useState } from 'react';
import { Check, Save } from 'lucide-react';
import {
  adminLogoFontStack,
  DEFAULT_ADMIN_BRANDING,
  normalizeAdminBranding,
} from '../../lib/branding.ts';
import type { AdminBranding, AdminLogoFont, SiteSettingsData } from '../../lib/types.ts';

const FONT_OPTIONS: Array<{ value: AdminLogoFont; label: string }> = [
  { value: 'display', label: 'Fraunces (editorial serif)' },
  { value: 'serif', label: 'Instrument Serif (classic)' },
  { value: 'sans', label: 'Plus Jakarta Sans (clean)' },
  { value: 'mono', label: 'JetBrains Mono (technical)' },
];

export default function BrandingTab({
  settings,
  bearerToken,
  onSaved,
}: {
  settings: SiteSettingsData;
  bearerToken: string;
  onSaved: () => void;
}) {
  const [brand, setBrand] = useState<AdminBranding>(
    normalizeAdminBranding(settings.adminBranding),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ kind: 'settings', settings: { adminBranding: brand } }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Could not save branding.');
        return;
      }
      setMessage('Branding saved. The admin console and sign-in screen use it now.');
      onSaved();
    } catch {
      setError('Network error while saving branding.');
    } finally {
      setSaving(false);
    }
  }

  const logoNode =
    brand.logoMode === 'image' && brand.logoImageUrl ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.logoImageUrl}
        alt={brand.logoText || 'Logo'}
        className="max-h-10 w-auto"
      />
    ) : (
      <span
        className="text-2xl leading-none"
        style={{
          fontFamily: adminLogoFontStack(brand.logoFont),
          color: brand.accentColor,
          fontWeight: 700,
          letterSpacing: '-0.01em',
        }}
      >
        {brand.logoText || 'Your Studio'}
      </span>
    );

  return (
    <form onSubmit={save} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Admin Panel Branding</h2>
          <p className="text-xs text-slate-500">
            Your product name, logo and accent colour for the studio console. Groomers see
            this, not our name.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-md disabled:opacity-50"
          style={{ backgroundColor: brand.accentColor }}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Branding'}
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <p className="text-xs font-semibold text-slate-700">Live preview</p>
        <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0" style={{ backgroundColor: brand.accentColor }}>
              {(brand.logoText || 'S').slice(0, 1).toUpperCase()}
            </div>
            {logoNode}
          </div>
          <span
            className="px-3 py-1.5 rounded-md text-xs font-semibold text-white whitespace-nowrap"
            style={{ backgroundColor: brand.accentColor }}
          >
            {brand.panelName || 'Studio Console'}
          </span>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-panel">
            Panel Name
          </label>
          <input
            id="brand-panel"
            type="text"
            maxLength={60}
            value={brand.panelName}
            onChange={(e) => setBrand({ ...brand, panelName: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            placeholder="Studio Console"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-accent">
            Accent Colour
          </label>
          <div className="flex items-center gap-2">
            <input
              id="brand-accent"
              type="color"
              value={brand.accentColor}
              onChange={(e) => setBrand({ ...brand, accentColor: e.target.value })}
              className="h-9 w-12 border border-slate-200 rounded-md bg-white"
            />
            <input
              aria-label="Accent colour hex"
              type="text"
              value={brand.accentColor}
              onChange={(e) => setBrand({ ...brand, accentColor: e.target.value })}
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-logo-mode">
            Logo Type
          </label>
          <select
            id="brand-logo-mode"
            value={brand.logoMode}
            onChange={(e) =>
              setBrand({ ...brand, logoMode: e.target.value === 'image' ? 'image' : 'text' })
            }
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
          >
            <option value="text">Text logo (choose a font)</option>
            <option value="image">Image logo (URL)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-logo-font">
            Text Logo Font
          </label>
          <select
            id="brand-logo-font"
            value={brand.logoFont}
            onChange={(e) => setBrand({ ...brand, logoFont: e.target.value as AdminLogoFont })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
          >
            {FONT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-logo-text">
            Logo Text
          </label>
          <input
            id="brand-logo-text"
            type="text"
            maxLength={40}
            value={brand.logoText}
            onChange={(e) => setBrand({ ...brand, logoText: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            style={{ fontFamily: adminLogoFontStack(brand.logoFont) }}
            placeholder="Your Brand"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-logo-image">
            Logo Image URL
          </label>
          <input
            id="brand-logo-image"
            type="text"
            value={brand.logoImageUrl}
            onChange={(e) => setBrand({ ...brand, logoImageUrl: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            placeholder="https://... or /images/logo.png"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-support-email">
            Support Email
          </label>
          <input
            id="brand-support-email"
            type="email"
            value={brand.supportEmail}
            onChange={(e) => setBrand({ ...brand, supportEmail: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            placeholder="help@yourbrand.com"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-support-url">
            Support Link
          </label>
          <input
            id="brand-support-url"
            type="text"
            value={brand.supportUrl}
            onChange={(e) => setBrand({ ...brand, supportUrl: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            placeholder="https://help.yourbrand.com"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="brand-footer">
            Console Footer Note
          </label>
          <input
            id="brand-footer"
            type="text"
            maxLength={120}
            value={brand.footerNote}
            onChange={(e) => setBrand({ ...brand, footerNote: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            placeholder="Leave empty to hide the footer note"
          />
        </div>
      </section>

      <p className="text-xs text-slate-500">
        The public website keeps the studio theme. This branding applies to the admin
        console and the sign-in screen.
      </p>
      <button
        type="button"
        onClick={() => setBrand(DEFAULT_ADMIN_BRANDING)}
        className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-4"
      >
        Reset to defaults
      </button>
    </form>
  );
}
