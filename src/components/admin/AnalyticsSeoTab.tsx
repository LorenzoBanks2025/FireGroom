'use client';

import React, { useState } from 'react';
import { Check, Save } from 'lucide-react';
import type { SiteSettingsData } from '../../lib/types.ts';

interface AnalyticsSeoTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

export default function AnalyticsSeoTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: AnalyticsSeoTabProps) {
  const [analytics, setAnalytics] = useState(settings.analyticsConfig);
  const [seo, setSeo] = useState(settings.seoConfig);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          kind: 'settings',
          settings: {
            analyticsConfig: analytics,
            seoConfig: seo,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        onSettingsUpdated(data.settings);
        setSaved('Saved Google Analytics, Facebook Pixel, and SEO configuration.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Analytics, Tracking Pixels & SEO
          </h2>
          <p className="text-xs text-slate-500">
            Configure GA4 measurement, Meta Facebook Pixel events, and OpenGraph search defaults.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {saved && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{saved}</span>
        </div>
      )}

      {/* Google Analytics */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Google Analytics (GA4)</h3>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={analytics.gaEnabled}
              onChange={(e) =>
                setAnalytics({ ...analytics, gaEnabled: e.target.checked })
              }
            />
            Enable GA4 Tracking
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Measurement ID
            </label>
            <input
              type="text"
              placeholder="G-XXXXXXXXXX"
              value={analytics.gaMeasurementId}
              onChange={(e) =>
                setAnalytics({ ...analytics, gaMeasurementId: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md font-mono"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={analytics.gaAnonymizeIp}
                onChange={(e) =>
                  setAnalytics({ ...analytics, gaAnonymizeIp: e.target.checked })
                }
              />
              Anonymize visitor IP addresses
            </label>
          </div>
        </div>
      </section>

      {/* Facebook Pixel */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Facebook / Meta Pixel</h3>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={analytics.fbPixelEnabled}
              onChange={(e) =>
                setAnalytics({ ...analytics, fbPixelEnabled: e.target.checked })
              }
            />
            Enable Meta Pixel
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Meta Pixel ID
          </label>
          <input
            type="text"
            placeholder="984512039481"
            value={analytics.fbPixelId}
            onChange={(e) =>
              setAnalytics({ ...analytics, fbPixelId: e.target.value })
            }
            className="w-full max-w-sm px-3 py-2 text-sm border border-slate-200 rounded-md font-mono"
          />
        </div>

        <div className="flex flex-wrap gap-6 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={analytics.trackPageView}
              onChange={(e) =>
                setAnalytics({ ...analytics, trackPageView: e.target.checked })
              }
            />
            Track PageView
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={analytics.trackInitiateCheckout}
              onChange={(e) =>
                setAnalytics({
                  ...analytics,
                  trackInitiateCheckout: e.target.checked,
                })
              }
            />
            Track InitiateCheckout
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={analytics.trackSchedule}
              onChange={(e) =>
                setAnalytics({ ...analytics, trackSchedule: e.target.checked })
              }
            />
            Track Schedule (Completed Booking)
          </label>
        </div>
      </section>

      {/* Global SEO */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Global SEO & OpenGraph</h3>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={seo.robotsIndex}
              onChange={(e) => setSeo({ ...seo, robotsIndex: e.target.checked })}
            />
            Allow Search Indexing
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Title Template
            </label>
            <input
              type="text"
              value={seo.titleTemplate}
              onChange={(e) => setSeo({ ...seo, titleTemplate: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Canonical Domain URL
            </label>
            <input
              type="url"
              value={seo.canonicalUrl}
              onChange={(e) => setSeo({ ...seo, canonicalUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Meta Description
            </label>
            <textarea
              rows={2}
              value={seo.defaultDescription}
              onChange={(e) =>
                setSeo({ ...seo, defaultDescription: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              OpenGraph Social Title
            </label>
            <input
              type="text"
              value={seo.ogTitle}
              onChange={(e) => setSeo({ ...seo, ogTitle: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              OpenGraph Image Path
            </label>
            <input
              type="text"
              value={seo.ogImage}
              onChange={(e) => setSeo({ ...seo, ogImage: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
