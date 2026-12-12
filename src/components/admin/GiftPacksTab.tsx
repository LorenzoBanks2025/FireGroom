'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Gift, Plus, Save, Ticket } from 'lucide-react';
import { formatCurrencyCents } from '../../lib/booking-logic.ts';
import type { CreditPurchase, CreditsConfig, SiteSettingsData } from '../../lib/types.ts';
import { normalizeCreditsConfig } from '../../lib/credits-rules.ts';

interface CreditRow extends CreditPurchase {
  clientName: string;
}

/**
 * Prepaid packs, gift cards and studio credit.
 *
 * The studio records money it already holds, then spends that credit on a
 * visit. No gateway is called here: a gift card sold online is a later step.
 */
export default function GiftPacksTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}) {
  const currency = settings.currency;
  const [config, setConfig] = useState<CreditsConfig>(() =>
    normalizeCreditsConfig(settings.creditsConfig),
  );
  const [credits, setCredits] = useState<CreditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [kind, setKind] = useState<'pack' | 'gift_card' | 'credit'>('gift_card');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('50');
  const [sessions, setSessions] = useState('5');
  const [clientEmail, setClientEmail] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [message, setMessage] = useState('');

  const [applyCode, setApplyCode] = useState('');
  const [applyBooking, setApplyBooking] = useState('');

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    }),
    [bearerToken],
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/credits', { headers: authHeaders(), cache: 'no-store' });
      const data = (await res.json()) as { credits?: CreditRow[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load credits.');
        return;
      }
      setCredits(data.credits ?? []);
      setError('');
    } catch {
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/credits', { headers: authHeaders(), cache: 'no-store' })
      .then(async (res) => ({ ok: res.ok, json: (await res.json()) as { credits?: CreditRow[]; error?: string } }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) {
          setError(json.error ?? 'Could not load credits.');
          return;
        }
        setCredits(json.credits ?? []);
        setError('');
      })
      .catch(() => {
        if (active) setError('Could not reach the server.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authHeaders]);

  async function saveConfig() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ kind: 'settings', settings: { creditsConfig: config } }),
      });
      const data = (await res.json()) as { settings?: SiteSettingsData; error?: string };
      if (!res.ok || !data.settings) {
        setError(data.error ?? 'Could not save the credit settings.');
        return;
      }
      onSettingsUpdated(data.settings);
      setNotice('Saved the credit settings.');
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  async function createCredit() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/credits', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          action: 'create',
          kind,
          label,
          amountCents: Math.round(Number(amount) * 100),
          sessionsTotal: kind === 'pack' ? Number(sessions) : 0,
          clientEmail,
          buyerName,
          buyerEmail,
          recipientName,
          recipientEmail,
          message,
        }),
      });
      const data = (await res.json()) as {
        credit?: CreditRow;
        delivery?: { status: string; error?: string };
        error?: string;
      };
      if (!res.ok || !data.credit) {
        setError(data.error ?? 'The credit was not created.');
        return;
      }
      setNotice(
        `Created ${data.credit.code} for ${formatCurrencyCents(data.credit.amountCents, currency)}. ` +
          (data.delivery?.status === 'sent'
            ? 'The code went out by email.'
            : data.delivery?.status === 'failed'
              ? `Email failed: ${data.delivery.error ?? 'unknown reason'}.`
              : `Email skipped: ${data.delivery?.error ?? 'email is not set up'}.`),
      );
      setLabel('');
      setMessage('');
      setRecipientName('');
      setRecipientEmail('');
      await load();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  async function applyCredit() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/credits', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          action: 'apply',
          creditCode: applyCode,
          bookingCode: applyBooking,
        }),
      });
      const data = (await res.json()) as {
        appliedCents?: number;
        balanceCents?: number;
        booking?: { paymentStatus: string };
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'The credit was not applied.');
        return;
      }
      setNotice(
        `Applied ${formatCurrencyCents(data.appliedCents ?? 0, currency)} to ${applyBooking.toUpperCase()}. ` +
          `${formatCurrencyCents(data.balanceCents ?? 0, currency)} left on the credit. ` +
          `Payment state: ${data.booking?.paymentStatus ?? 'unchanged'}.`,
      );
      setApplyCode('');
      setApplyBooking('');
      await load();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  async function voidCredit(id: number, code: string) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/admin/credits', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action: 'void', id, reason: 'Voided by the studio' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'The credit was not voided.');
        return;
      }
      setNotice(`Credit ${code} is now empty.`);
      await load();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-3">
          <Ticket className="w-5 h-5 text-slate-400 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Prepaid packs, gift cards and credit</h2>
            <p className="text-xs text-slate-500">
              Record money the studio already holds, then spend it on a visit. Nothing is charged
              here.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="h-4 w-4"
            />
            Turn credit on
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={config.allowGiftCards}
              onChange={(e) => setConfig({ ...config, allowGiftCards: e.target.checked })}
              className="h-4 w-4"
            />
            Sell gift cards
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Expires after (months)
            <input
              type="number"
              min={0}
              max={120}
              value={config.expiryMonths}
              onChange={(e) => setConfig({ ...config, expiryMonths: Number(e.target.value) })}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
        </div>
        <p className="text-xs text-slate-500">0 months means a credit never expires.</p>

        <button
          type="button"
          onClick={() => void saveConfig()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          Save settings
        </button>
      </div>

      {notice ? (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}
      {error ? (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-900">New credit</h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Type
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as 'pack' | 'gift_card' | 'credit')}
                className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              >
                <option value="gift_card">Gift card</option>
                <option value="pack">Prepaid pack</option>
                <option value="credit">Studio credit</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Amount ({currency})
              <input
                type="number"
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
          </div>

          {kind === 'pack' ? (
            <label className="text-xs font-semibold text-slate-700">
              Visits in the pack
              <input
                type="number"
                min={1}
                value={sessions}
                onChange={(e) => setSessions(e.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
          ) : null}

          <label className="text-xs font-semibold text-slate-700">
            Label (optional)
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={kind === 'pack' ? '5 groom pack' : 'Birthday gift'}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Client email (optional)
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="Known client, so it shows on their record"
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Buyer name
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Buyer email
              <input
                type="email"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
          </div>

          <label className="text-xs font-semibold text-slate-700">
            Recipient name
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Recipient email (the code goes here)
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Message (optional)
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>

          <button
            type="button"
            onClick={() => void createCredit()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Create credit
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Spend a credit on a visit</h3>
          <p className="text-xs text-slate-500">
            The visit is paid with the credit first. Credit never goes above what the visit still
            owes.
          </p>
          <label className="text-xs font-semibold text-slate-700">
            Credit code
            <input
              type="text"
              value={applyCode}
              onChange={(e) => setApplyCode(e.target.value.toUpperCase())}
              placeholder="FGGC-8HK2"
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm uppercase"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Booking code
            <input
              type="text"
              value={applyBooking}
              onChange={(e) => setApplyBooking(e.target.value.toUpperCase())}
              placeholder="FG-1042"
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm uppercase"
            />
          </label>
          <button
            type="button"
            onClick={() => void applyCredit()}
            disabled={busy || !applyCode || !applyBooking}
            className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md disabled:opacity-50"
          >
            Apply credit
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Credits ({credits.length})</h3>
        </div>
        {loading ? (
          <p className="px-5 py-6 text-xs text-slate-500">Loading credits…</p>
        ) : credits.length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-500">No credits yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Code</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Client</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Worth</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Left</th>
                  <th className="px-3 py-2.5 font-semibold">Visits</th>
                  <th className="px-3 py-2.5 font-semibold">Expires</th>
                  <th className="px-5 py-2.5 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {credits.map((credit) => (
                  <tr key={credit.id}>
                    <td className="px-5 py-2.5 font-mono font-semibold text-slate-900">{credit.code}</td>
                    <td className="px-3 py-2.5 text-slate-600">{credit.label || credit.kind}</td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {credit.clientName || credit.recipientName || credit.buyerName || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {formatCurrencyCents(credit.amountCents, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-slate-900">
                      {formatCurrencyCents(credit.balanceCents, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {credit.sessionsTotal > 0
                        ? `${Math.max(0, credit.sessionsTotal - credit.sessionsUsed)} of ${credit.sessionsTotal} left`
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {credit.expiresAt ? credit.expiresAt.slice(0, 10) : 'Never'}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setApplyCode(credit.code)}
                        className="mr-2 text-xs font-semibold text-slate-700 underline"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => void voidCredit(credit.id, credit.code)}
                        disabled={busy || credit.balanceCents <= 0}
                        className="text-xs font-semibold text-red-600 underline disabled:opacity-40"
                      >
                        Void
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
