'use client';

import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { THEME_LIST } from '../../lib/themes.ts';
import type { SiteSettingsData, ThemeId } from '../../lib/types.ts';

interface ThemesManagerTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

export default function ThemesManagerTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: ThemesManagerTabProps) {
  const [savingId, setSavingId] = useState<ThemeId | null>(null);
  const [notice, setNotice] = useState('');

  async function activateTheme(themeId: ThemeId) {
    setSavingId(themeId);
    setNotice('');
    try {
      const res = await fetch('/api/admin/cms', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ kind: 'theme', themeId }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        onSettingsUpdated(data.settings);
        const spec = THEME_LIST.find((t) => t.id === themeId);
        setNotice(`Activated theme: ${spec?.name ?? themeId}.`);
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {THEME_LIST.length} Expressive Studio Themes
          </h2>
          <p className="text-xs text-slate-600">
            Each theme swaps the type pairing, color system, border geometry,
            hero architecture, button and card shapes, image treatment,
            decorative motif, and pricing layout.
          </p>
        </div>
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-md text-slate-800 hover:bg-slate-50"
        >
          Preview Live Website ↗
        </a>
      </div>

      {notice && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {THEME_LIST.map((t) => {
          const isActive = settings.activeThemeId === t.id;
          return (
            <article
              key={t.id}
              className={`bg-white border rounded-lg overflow-hidden flex flex-col justify-between transition-colors ${
                isActive ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
              }`}
            >
              {/* Live Mini Specimen */}
              <div>
                <div
                  className="p-5 border-b space-y-4"
                  style={{
                    backgroundColor: t.palette.canvas,
                    color: t.palette.ink,
                    borderColor: t.palette.border,
                    fontFamily: t.bodyFontVar,
                  }}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold" style={{ fontFamily: t.displayFontVar }}>
                      {settings.businessName}
                    </span>
                    <span
                      className={`px-2 py-0.5 font-semibold ${t.geometry.buttonClass}`}
                      style={{
                        backgroundColor: t.palette.accent,
                        color: t.palette.accentInk,
                      }}
                    >
                      Book Now
                    </span>
                  </div>

                  <div
                    className={`p-3.5 border space-y-2 ${t.geometry.cardClass}`}
                    style={{
                      backgroundColor: t.palette.surface,
                      borderColor: t.palette.border,
                    }}
                  >
                    <p
                      className="text-base font-semibold leading-tight"
                      style={{ fontFamily: t.displayFontVar }}
                    >
                      Calm Canine Grooming
                    </p>
                    <p className="text-[11px]" style={{ color: t.palette.muted }}>
                      {t.geometry.heroLayout.replace('-', ' ')} · {t.geometry.radiusLabel}
                    </p>
                    <p className="text-[11px]" style={{ color: t.palette.muted }}>
                      Motif: {t.style.motif} · {t.geometry.pricingLayout.replace('-', ' ')}
                    </p>
                  </div>

                  {/* Color Palette Swatches */}
                  <div className="flex items-center gap-1.5">
                    {[
                      t.palette.canvas,
                      t.palette.surfaceAlt,
                      t.palette.ink,
                      t.palette.accent,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        title={hex}
                        className="w-5 h-5 rounded-sm border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{t.name}</h3>
                    {isActive && (
                      <span className="text-xs font-semibold text-emerald-700">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">{t.subtitle}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {t.description}
                  </p>
                  <p className="text-[11px] text-slate-500 pt-1">
                    Type: {t.displayFontName} + {t.bodyFontName}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5">
                <button
                  type="button"
                  disabled={isActive || savingId === t.id}
                  onClick={() => activateTheme(t.id)}
                  className={`w-full py-2 px-4 text-xs font-semibold rounded-md transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-slate-500 cursor-default'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isActive
                    ? 'Currently Active'
                    : savingId === t.id
                      ? 'Activating...'
                      : `Activate ${t.name}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
