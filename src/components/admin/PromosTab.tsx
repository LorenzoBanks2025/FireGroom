'use client';

import React, { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Tag, Trash2 } from 'lucide-react';
import { formatCurrencyCents } from '../../lib/booking-logic.ts';
import type { PromoCodeItem, SiteSettingsData } from '../../lib/types.ts';
import { normalizePromoCode, usesLeft } from '../../lib/promo.ts';

interface PromosTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

interface DraftCode {
  code: string;
  label: string;
  kind: 'percent' | 'amount';
  value: string;
  minTotal: string;
  startsAt: string;
  endsAt: string;
  maxUses: string;
  audience: 'all' | 'new_clients';
}

const EMPTY_DRAFT: DraftCode = {
  code: '',
  label: '',
  kind: 'percent',
  value: '10',
  minTotal: '',
  startsAt: '',
  endsAt: '',
  maxUses: '',
  audience: 'all',
};

/** Promo codes take money off a visit. The rules live in src/lib/promo.ts. */
export default function PromosTab({ settings, bearerToken }: PromosTabProps) {
  const [codes, setCodes] = useState<PromoCodeItem[]>([]);
  const [draft, setDraft] = useState<DraftCode>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const money = (cents: number) => formatCurrencyCents(cents, settings.currency);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/promos', { headers: { Authorization: `Bearer ${bearerToken}` } })
      .then(async (res) => ({
        ok: res.ok,
        json: (await res.json()) as { promos?: PromoCodeItem[]; error?: string },
      }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) {
          setError(json.error ?? 'The codes could not be loaded.');
          return;
        }
        setCodes(json.promos ?? []);
        setError('');
      })
      .catch(() => {
        if (active) setError('The codes could not be loaded. Check the connection.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bearerToken]);

  async function createCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/promos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          code: normalizePromoCode(draft.code),
          label: draft.label,
          kind: draft.kind,
          value: Number(draft.value) || 0,
          minTotalCents: Math.round((Number(draft.minTotal) || 0) * 100),
          startsAt: draft.startsAt || null,
          endsAt: draft.endsAt || null,
          maxUses: Number(draft.maxUses) || 0,
          audience: draft.audience,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'The code was not saved.');
        return;
      }
      setCodes((prev) => [data.promo as PromoCodeItem, ...prev]);
      setDraft(EMPTY_DRAFT);
      setNotice(`Code ${data.promo.code} is ready to use.`);
    } catch {
      setError('The code was not saved. Check the connection.');
    } finally {
      setBusy(false);
    }
  }

  async function stopCode(item: PromoCodeItem) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/promos', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'The code was not stopped.');
        return;
      }
      setCodes((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, active: false } : row)),
      );
      setNotice(`Code ${item.code} is now stopped.`);
    } catch {
      setError('The code was not stopped. Check the connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-semibold text-slate-900">Promo Codes</h2>
        <p className="text-xs text-slate-500">
          A code takes money off a visit. The client types it at the review step, and
          the server checks it again when the booking is saved.
        </p>
      </div>

      {error && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={createCode} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">New code</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="promo-code" className="block text-xs font-semibold text-slate-700 mb-1">
              Code
            </label>
            <input
              id="promo-code"
              type="text"
              maxLength={24}
              value={draft.code}
              onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
              placeholder="FIRST10"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md uppercase"
            />
          </div>
          <div>
            <label htmlFor="promo-label" className="block text-xs font-semibold text-slate-700 mb-1">
              Shown to the client
            </label>
            <input
              id="promo-label"
              type="text"
              maxLength={80}
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              placeholder="First visit"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="promo-kind" className="block text-xs font-semibold text-slate-700 mb-1">
              Takes off
            </label>
            <select
              id="promo-kind"
              value={draft.kind}
              onChange={(e) =>
                setDraft({ ...draft, kind: e.target.value === 'amount' ? 'amount' : 'percent' })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              <option value="percent">A percent</option>
              <option value="amount">A fixed amount</option>
            </select>
          </div>
          <div>
            <label htmlFor="promo-value" className="block text-xs font-semibold text-slate-700 mb-1">
              {draft.kind === 'percent' ? 'Percent' : `Amount (${settings.currency})`}
            </label>
            <input
              id="promo-value"
              type="number"
              min={0}
              step={draft.kind === 'percent' ? 1 : 0.01}
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="promo-min" className="block text-xs font-semibold text-slate-700 mb-1">
              Smallest visit ({settings.currency})
            </label>
            <input
              id="promo-min"
              type="number"
              min={0}
              step={0.01}
              value={draft.minTotal}
              onChange={(e) => setDraft({ ...draft, minTotal: e.target.value })}
              placeholder="0"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="promo-start" className="block text-xs font-semibold text-slate-700 mb-1">
              Starts
            </label>
            <input
              id="promo-start"
              type="date"
              value={draft.startsAt}
              onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="promo-end" className="block text-xs font-semibold text-slate-700 mb-1">
              Ends
            </label>
            <input
              id="promo-end"
              type="date"
              value={draft.endsAt}
              onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="promo-uses" className="block text-xs font-semibold text-slate-700 mb-1">
              Use limit
            </label>
            <input
              id="promo-uses"
              type="number"
              min={0}
              value={draft.maxUses}
              onChange={(e) => setDraft({ ...draft, maxUses: e.target.value })}
              placeholder="No limit"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
        </div>

        <label className="flex items-start gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={draft.audience === 'new_clients'}
            onChange={(e) =>
              setDraft({ ...draft, audience: e.target.checked ? 'new_clients' : 'all' })
            }
          />
          <span>
            New clients only.
            <span className="block text-[11px] text-slate-500">
              A client counts as new until they have one finished visit.
            </span>
          </span>
        </label>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          {busy ? 'Saving...' : 'Create code'}
        </button>
      </form>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Codes</h3>
          <span className="text-xs text-slate-500">{codes.length} total</span>
        </div>

        {loading ? (
          <div className="p-6 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading codes...
          </div>
        ) : codes.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">No codes yet. Make one above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="text-left font-semibold px-5 py-2.5">Code</th>
                  <th className="text-left font-semibold px-3 py-2.5">Takes off</th>
                  <th className="text-left font-semibold px-3 py-2.5">Used</th>
                  <th className="text-left font-semibold px-3 py-2.5">Ends</th>
                  <th className="text-left font-semibold px-3 py-2.5">State</th>
                  <th className="text-right font-semibold px-5 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {codes.map((item) => {
                  const left = usesLeft(item);
                  return (
                    <tr key={item.id}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{item.code}</p>
                        <p className="text-slate-500">
                          {item.label || 'No label'}
                          {item.audience === 'new_clients' ? ' · new clients only' : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-700">
                        {item.kind === 'percent' ? `${item.value}%` : money(item.value)}
                        {item.minTotalCents > 0 ? (
                          <span className="block text-slate-400">
                            from {money(item.minTotalCents)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-slate-700">
                        {item.uses}
                        <span className="block text-slate-400">
                          {left < 0 ? 'no limit' : `${left} left`}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-700">
                        {item.endsAt ? item.endsAt.slice(0, 10) : 'open'}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            item.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {item.active ? 'Live' : 'Stopped'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {item.active && (
                          <button
                            type="button"
                            onClick={() => void stopCode(item)}
                            disabled={busy}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Stop
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
