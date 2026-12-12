'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Send, Star } from 'lucide-react';
import type { ReviewsConfig, SiteSettingsData } from '../../lib/types.ts';

interface ReviewRow {
  id: number;
  bookingCode: string;
  authorName: string;
  dogName: string;
  rating: number;
  body: string;
  published: boolean;
  submittedAt: string | null;
  createdAt: string;
}

interface WaitRow {
  id: number;
  clientName: string;
  email: string;
  phone: string;
  serviceName: string;
  preferredDate: string;
  preferredTime: string;
  notes: string;
  status: string;
  createdAt: string;
}

const DEFAULT_CONFIG: ReviewsConfig = {
  enabled: false,
  delayHours: 24,
  askByEmail: true,
  askBySms: false,
  autoPublish: true,
  minRatingToPublish: 4,
};

function readConfig(raw: unknown): ReviewsConfig {
  const value = (raw ?? {}) as Partial<ReviewsConfig>;
  return {
    enabled: Boolean(value.enabled ?? DEFAULT_CONFIG.enabled),
    delayHours: Number(value.delayHours ?? DEFAULT_CONFIG.delayHours),
    askByEmail: Boolean(value.askByEmail ?? DEFAULT_CONFIG.askByEmail),
    askBySms: Boolean(value.askBySms ?? DEFAULT_CONFIG.askBySms),
    autoPublish: Boolean(value.autoPublish ?? DEFAULT_CONFIG.autoPublish),
    minRatingToPublish: Number(
      value.minRatingToPublish ?? DEFAULT_CONFIG.minRatingToPublish,
    ),
  };
}

function formatTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function Stars({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${score} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`w-3 h-3 ${
            star <= score ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
          }`}
        />
      ))}
    </span>
  );
}

/** Review requests after a visit, and the waiting list for a full day. */
export default function ReviewsWaitlistTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}) {
  const [config, setConfig] = useState<ReviewsConfig>(readConfig(settings.reviewsConfig));
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [tone, setTone] = useState<'ok' | 'error'>('ok');

  const auth = { Authorization: `Bearer ${bearerToken}` };

  const apply = useCallback((nextReviews?: ReviewRow[], nextWait?: WaitRow[]) => {
    if (nextReviews) setReviews(nextReviews);
    if (nextWait) setWaitlist(nextWait);
  }, []);

  const fetchAll = useCallback(async () => {
    const [reviewRes, waitRes] = await Promise.all([
      fetch('/api/admin/reviews', { headers: auth }),
      fetch('/api/admin/waitlist', { headers: auth }),
    ]);
    const reviewJson = (await reviewRes.json().catch(() => ({}))) as {
      reviews?: ReviewRow[];
    };
    const waitJson = (await waitRes.json().catch(() => ({}))) as { entries?: WaitRow[] };
    return {
      reviews: reviewRes.ok ? (reviewJson.reviews ?? []) : undefined,
      entries: waitRes.ok ? (waitJson.entries ?? []) : undefined,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bearerToken]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (active) apply(data.reviews, data.entries);
      })
      .catch(() => {
        if (active) {
          setTone('error');
          setNotice('Could not load reviews or the waiting list.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apply, fetchAll]);

  async function refresh() {
    setLoading(true);
    setNotice('');
    try {
      const data = await fetchAll();
      apply(data.reviews, data.entries);
    } catch {
      setTone('error');
      setNotice('Could not load reviews or the waiting list.');
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'settings', settings: { reviewsConfig: config } }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        settings?: SiteSettingsData;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        setTone('error');
        setNotice(data.error ?? 'The review settings did not save.');
        return;
      }
      onSettingsUpdated(data.settings);
      setTone('ok');
      setNotice('Review settings saved.');
    } catch {
      setTone('error');
      setNotice('Network error while saving.');
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(row: ReviewRow) {
    setBusyId(row.id);
    setNotice('');
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, published: !row.published }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reviews?: ReviewRow[];
        error?: string;
      };
      if (!res.ok) {
        setTone('error');
        setNotice(data.error ?? 'The review did not change.');
        return;
      }
      if (data.reviews) setReviews(data.reviews);
      setTone('ok');
      setNotice(row.published ? 'Review hidden.' : 'Review published.');
    } catch {
      setTone('error');
      setNotice('Network error while changing the review.');
    } finally {
      setBusyId(null);
    }
  }

  async function moveEntry(row: WaitRow, status: string) {
    setBusyId(row.id);
    setNotice('');
    try {
      const res = await fetch('/api/admin/waitlist', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status', id: row.id, status }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        entries?: WaitRow[];
        error?: string;
      };
      if (!res.ok) {
        setTone('error');
        setNotice(data.error ?? 'The entry did not change.');
        return;
      }
      if (data.entries) setWaitlist(data.entries);
      setTone('ok');
      setNotice(`Entry marked ${status}.`);
    } catch {
      setTone('error');
      setNotice('Network error while changing the entry.');
    } finally {
      setBusyId(null);
    }
  }

  async function notify(row: WaitRow) {
    setBusyId(row.id);
    setNotice('');
    try {
      const res = await fetch('/api/admin/waitlist', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'notify', id: row.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        entries?: WaitRow[];
        delivered?: boolean;
        email?: string;
        sms?: string;
        error?: string;
      };
      if (data.entries) setWaitlist(data.entries);
      if (!res.ok) {
        setTone('error');
        setNotice(data.error ?? 'The offer did not go out.');
        return;
      }
      setTone(data.delivered ? 'ok' : 'error');
      setNotice(
        data.delivered
          ? `Offer sent. Email: ${data.email}. SMS: ${data.sms}.`
          : `Nothing went out. Email: ${data.email}. SMS: ${data.sms}. ${data.error ?? ''}`.trim(),
      );
    } catch {
      setTone('error');
      setNotice('Network error while sending the offer.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <p
          role="status"
          className={`text-xs font-medium ${tone === 'ok' ? 'text-teal-700' : 'text-red-600'}`}
        >
          {notice}
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Reviews</h2>
            <p className="text-xs text-slate-500">
              After a visit, the app asks the client for a review. A review goes on the
              site by the rule below. The client can rate 1 to 5 stars.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save settings
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
          />
          Ask for a review after each completed visit
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Wait after the visit (hours)
            </label>
            <input
              type="number"
              min={0}
              max={168}
              value={config.delayHours}
              onChange={(e) => setConfig({ ...config, delayHours: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Publish from this rating
            </label>
            <select
              value={config.minRatingToPublish}
              onChange={(e) =>
                setConfig({ ...config, minRatingToPublish: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              {[1, 2, 3, 4, 5].map((stars) => (
                <option key={stars} value={stars}>
                  {stars} stars
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2 pt-5">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={config.autoPublish}
                onChange={(e) => setConfig({ ...config, autoPublish: e.target.checked })}
              />
              Publish every review at once
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={config.askByEmail}
              onChange={(e) => setConfig({ ...config, askByEmail: e.target.checked })}
            />
            Ask by email
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={config.askBySms}
              onChange={(e) => setConfig({ ...config, askBySms: e.target.checked })}
            />
            Ask by SMS, when the client agreed to texts
          </label>
        </div>
        <p className="text-[11px] text-slate-500">
          The ask goes out only when email or SMS is set up in System → API Keys &amp;
          Secrets. A message that does not go out is tried again on the next job run.
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Reviews ({reviews.length})</h3>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
        {loading && reviews.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading reviews…
          </p>
        ) : reviews.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No reviews yet. Turn the ask on, then complete a visit.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[10px]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">When</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Client</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Stars</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Review</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Booking</th>
                  <th className="text-left px-4 py-2.5 font-semibold">On site</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviews.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap tabular-nums">
                      {formatTime(row.submittedAt ?? row.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {row.authorName || '—'}
                      {row.dogName && (
                        <span className="block text-[11px] text-slate-400">{row.dogName}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Stars score={row.rating} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 max-w-xs">
                      {row.submittedAt ? row.body || '—' : 'Not sent yet'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {row.bookingCode || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => void togglePublished(row)}
                        disabled={busyId === row.id || !row.submittedAt}
                        className="px-2.5 py-1 text-[11px] font-semibold border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
                      >
                        {row.published ? 'Hide' : 'Publish'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            Waiting list ({waitlist.length})
          </h3>
          <p className="text-xs text-slate-500">
            A client adds themselves when a day is full. Send the offer when a slot frees up.
            The line under the button says what the app really sent.
          </p>
        </div>
        {waitlist.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">The waiting list is empty.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[10px]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Client</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Contact</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Wants</th>
                  <th className="text-left px-4 py-2.5 font-semibold">State</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {waitlist.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-2.5 text-slate-700">{row.clientName}</td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {row.email && <span className="block">{row.email}</span>}
                      {row.phone && <span className="block">{row.phone}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {[row.serviceName, row.preferredDate, row.preferredTime]
                        .filter(Boolean)
                        .join(' · ') || 'Any time'}
                      {row.notes && (
                        <span className="block text-[11px] text-slate-400">{row.notes}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={row.status}
                        onChange={(e) => void moveEntry(row, e.target.value)}
                        disabled={busyId === row.id}
                        className="px-2 py-1 text-[11px] border border-slate-200 rounded-md bg-white"
                      >
                        <option value="waiting">Waiting</option>
                        <option value="offered">Offered</option>
                        <option value="filled">Filled</option>
                        <option value="closed">Closed</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => void notify(row)}
                        disabled={busyId === row.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
                      >
                        {busyId === row.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        Send offer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
