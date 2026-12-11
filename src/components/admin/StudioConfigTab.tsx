'use client';

import React, { useState } from 'react';
import { Check, Plus, Save, Trash2 } from 'lucide-react';
import type { ServiceItem, SiteSettingsData } from '../../lib/types.ts';

interface StudioConfigTabProps {
  mode: 'services' | 'business';
  settings: SiteSettingsData;
  services: ServiceItem[];
  bearerToken: string;
  onRefresh: () => void;
}

export default function StudioConfigTab({
  mode,
  settings,
  services,
  bearerToken,
  onRefresh,
}: StudioConfigTabProps) {
  const [biz, setBiz] = useState(settings);
  const [editingSvc, setEditingSvc] = useState<ServiceItem | null>(services[0] ?? null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  async function saveBusinessAndHours(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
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
            businessName: biz.businessName,
            tagline: biz.tagline,
            logoUrl: biz.logoUrl,
            phone: biz.phone,
            email: biz.email,
            address: biz.address,
            timezone: biz.timezone,
            currency: biz.currency,
            cancellationWindowHours: biz.cancellationWindowHours,
            slotIntervalMinutes: biz.slotIntervalMinutes,
            operatingHours: biz.operatingHours,
          },
        }),
      });
      if (res.ok) {
        setSavedMsg('Saved studio configuration and operating hours.');
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function saveService(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSvc) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          kind: 'service',
          service: {
            ...editingSvc,
            id: editingSvc.id > 0 ? editingSvc.id : undefined,
            slug:
              editingSvc.slug.trim() ||
              editingSvc.name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/(^-|-$)/g, ''),
          },
        }),
      });
      if (res.ok) {
        setSavedMsg(`Saved service "${editingSvc.name}".`);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteService(id: number) {
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({ kind: 'service_delete', serviceId: id }),
    });
    if (res.ok) {
      setEditingSvc(null);
      setSavedMsg('Service removed.');
      onRefresh();
    }
  }

  function startNewService() {
    setEditingSvc({
      id: 0,
      slug: '',
      name: 'New Grooming Package',
      category: 'package',
      description: 'Describe what is included in this service.',
      durationMinutes: 60,
      priceSmall: 6500,
      priceMedium: 8000,
      priceLarge: 9500,
      priceXl: 11500,
      features: ['Botanical wash', 'Blow dry & brush-out'],
      imageUrl: '/images/service_bath_brush_1797009466146.jpg',
      popular: false,
      active: true,
      sortOrder: services.length + 1,
    });
  }

  if (mode === 'business') {
    return (
      <form onSubmit={saveBusinessAndHours} className="space-y-6 max-w-4xl">
        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Logo, Business Details & Booking Rules
            </h2>
            <p className="text-xs text-slate-500">
              Update salon name, brand logo, contact info, timezone, and cancellation policy.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Business Details'}
          </button>
        </div>

        {savedMsg && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
            <Check className="w-4 h-4" />
            <span>{savedMsg}</span>
          </div>
        )}

        <section className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Business Name
            </label>
            <input
              type="text"
              value={biz.businessName}
              onChange={(e) => setBiz({ ...biz, businessName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Logo URL (Optional)
            </label>
            <input
              type="text"
              placeholder="https://... or /images/logo.png"
              value={biz.logoUrl}
              onChange={(e) => setBiz({ ...biz, logoUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Studio Tagline
            </label>
            <input
              type="text"
              value={biz.tagline}
              onChange={(e) => setBiz({ ...biz, tagline: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Studio Phone
            </label>
            <input
              type="text"
              value={biz.phone}
              onChange={(e) => setBiz({ ...biz, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Studio Email
            </label>
            <input
              type="email"
              value={biz.email}
              onChange={(e) => setBiz({ ...biz, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Street Address
            </label>
            <input
              type="text"
              value={biz.address}
              onChange={(e) => setBiz({ ...biz, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Timezone
            </label>
            <input
              type="text"
              value={biz.timezone}
              onChange={(e) => setBiz({ ...biz, timezone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cancellation Notice Window (Hours)
            </label>
            <input
              type="number"
              min={0}
              value={biz.cancellationWindowHours}
              onChange={(e) =>
                setBiz({ ...biz, cancellationWindowHours: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md tabular-nums"
            />
          </div>
        </section>
      </form>
    );
  }

  return (
    <div className="space-y-8">
      {savedMsg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Services & Pricing Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Services & Pricing Packages
            </h3>
            <button
              type="button"
              onClick={startNewService}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-900 text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Service
            </button>
          </div>
          <div className="space-y-2">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setEditingSvc({ ...s })}
                className={`w-full text-left p-3 rounded-md border flex items-center justify-between gap-2 ${
                  editingSvc?.id === s.id
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900">{s.name}</p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {s.category} · {s.durationMinutes} min · {s.active ? 'Active' : 'Hidden'}
                  </p>
                </div>
                <span className="text-xs font-bold tabular-nums text-slate-700">
                  ${(s.priceSmall / 100).toFixed(0)}–${(s.priceXl / 100).toFixed(0)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {editingSvc && (
          <form
            onSubmit={saveService}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingSvc.id === 0 ? 'Create New Service' : `Edit ${editingSvc.name}`}
              </h3>
              <div className="flex items-center gap-2">
                {editingSvc.id > 0 && (
                  <button
                    type="button"
                    onClick={() => deleteService(editingSvc.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 border border-slate-200 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Service
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service Name
                </label>
                <input
                  type="text"
                  required
                  value={editingSvc.name}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, name: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={editingSvc.category}
                  onChange={(e) =>
                    setEditingSvc({
                      ...editingSvc,
                      category: e.target.value as 'package' | 'addon',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value="package">Full Grooming Package</option>
                  <option value="addon">Optional Add-On</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={editingSvc.description}
                onChange={(e) =>
                  setEditingSvc({ ...editingSvc, description: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Minutes
                </label>
                <input
                  type="number"
                  value={editingSvc.durationMinutes}
                  onChange={(e) =>
                    setEditingSvc({
                      ...editingSvc,
                      durationMinutes: Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Small (¢)
                </label>
                <input
                  type="number"
                  value={editingSvc.priceSmall}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, priceSmall: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Medium (¢)
                </label>
                <input
                  type="number"
                  value={editingSvc.priceMedium}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, priceMedium: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Large (¢)
                </label>
                <input
                  type="number"
                  value={editingSvc.priceLarge}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, priceLarge: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  XL (¢)
                </label>
                <input
                  type="number"
                  value={editingSvc.priceXl}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, priceXl: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center gap-6 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingSvc.active}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, active: e.target.checked })
                  }
                />
                Active on booking & pricing pages
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingSvc.popular}
                  onChange={(e) =>
                    setEditingSvc({ ...editingSvc, popular: e.target.checked })
                  }
                />
                Highlight as Most Booked
              </label>
            </div>
          </form>
        )}
      </div>

      {/* Operating Hours Editor */}
      <form
        onSubmit={saveBusinessAndHours}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Operating Hours & Slot Intervals
            </h3>
            <p className="text-xs text-slate-500">
              Public booking slots are dynamically generated from these hours.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              aria-label="Booking slot interval"
              value={biz.slotIntervalMinutes}
              onChange={(e) =>
                setBiz({ ...biz, slotIntervalMinutes: Number(e.target.value) })
              }
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value={30}>30 min intervals</option>
              <option value={60}>60 min intervals</option>
              <option value={90}>90 min intervals</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md"
            >
              <Save className="w-3.5 h-3.5" />
              Save Operating Hours
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {biz.operatingHours.map((oh, idx) => (
            <div
              key={oh.day}
              className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{oh.label}</span>
                <label className="inline-flex items-center gap-1.5 text-slate-600">
                  <input
                    type="checkbox"
                    checked={oh.closed}
                    onChange={(e) => {
                      const next = biz.operatingHours.map((d, i) =>
                        i === idx ? { ...d, closed: e.target.checked } : d,
                      );
                      setBiz({ ...biz, operatingHours: next });
                    }}
                  />
                  Closed
                </label>
              </div>
              {!oh.closed && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={oh.open}
                    onChange={(e) => {
                      const next = biz.operatingHours.map((d, i) =>
                        i === idx ? { ...d, open: e.target.value } : d,
                      );
                      setBiz({ ...biz, operatingHours: next });
                    }}
                    className="px-2 py-1 border border-slate-200 rounded bg-white"
                  />
                  <input
                    type="time"
                    value={oh.close}
                    onChange={(e) => {
                      const next = biz.operatingHours.map((d, i) =>
                        i === idx ? { ...d, close: e.target.value } : d,
                      );
                      setBiz({ ...biz, operatingHours: next });
                    }}
                    className="px-2 py-1 border border-slate-200 rounded bg-white"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}
