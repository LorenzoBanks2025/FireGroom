'use client';

import React, { useState } from 'react';
import { Check, Save } from 'lucide-react';
import type { ClientAccountConfig, NoShowConfig, SiteSettingsData } from '../../lib/types.ts';
import { formatCurrencyCents } from '../../lib/booking-logic.ts';
import { noShowFeeCents, readNoShowConfig } from '../../lib/payments/no-show-rules.ts';

interface PoliciesTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

/** A sample visit, so the studio sees the fee before it saves. */
const SAMPLE_TOTAL_CENTS = 8000;

export default function PoliciesTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: PoliciesTabProps) {
  const [policy, setPolicy] = useState<NoShowConfig>(readNoShowConfig(settings.noShowConfig));
  const [clientPage, setClientPage] = useState<ClientAccountConfig>({
    ...({
      enabled: true,
      linkExpiryMinutes: 30,
      allowRebook: true,
    } as ClientAccountConfig),
    ...((settings.clientAccountConfig ?? {}) as Partial<ClientAccountConfig>),
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const currency = settings.currency;
  const depositPercent = Number(settings.paymentConfig?.depositPercent ?? 0);
  const depositCents =
    depositPercent > 0 && depositPercent < 100
      ? Math.round((SAMPLE_TOTAL_CENTS * depositPercent) / 100)
      : SAMPLE_TOTAL_CENTS;

  const withDeposit = noShowFeeCents({
    config: policy,
    totalCents: SAMPLE_TOTAL_CENTS,
    amountPaidCents: depositCents,
    amountAuthorizedCents: 0,
    depositCents,
    currency,
  });
  const withHold = noShowFeeCents({
    config: policy,
    totalCents: SAMPLE_TOTAL_CENTS,
    amountPaidCents: 0,
    amountAuthorizedCents: SAMPLE_TOTAL_CENTS,
    depositCents,
    currency,
  });
  const withNothing = noShowFeeCents({
    config: policy,
    totalCents: SAMPLE_TOTAL_CENTS,
    amountPaidCents: 0,
    amountAuthorizedCents: 0,
    depositCents,
    currency,
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved('');
    setErrorMessage('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          kind: 'settings',
          settings: { noShowConfig: policy, clientAccountConfig: clientPage },
        }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        onSettingsUpdated(data.settings);
        setSaved('Saved the no-show policy and the client page settings.');
      } else {
        setErrorMessage(
          typeof data?.error === 'string' ? data.error : 'The policy was not saved.',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            No-Show & Late Cancellation Policy
          </h2>
          <p className="text-xs text-slate-500">
            What the studio does when a client misses a visit, or cancels inside the change
            window.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Policy'}
        </button>
      </div>

      {errorMessage && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
          {errorMessage}
        </div>
      )}

      {saved && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{saved}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">The Rule</h3>

          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={policy.enabled}
              onChange={(e) => setPolicy({ ...policy, enabled: e.target.checked })}
            />
            <span>
              Charge a fee when a client misses a visit.
              <span className="block text-[11px] text-slate-500">
                When this is off, a missed visit costs the studio nothing.
              </span>
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fee Rule</label>
            <select
              value={policy.feeMode}
              onChange={(e) =>
                setPolicy({
                  ...policy,
                  feeMode: e.target.value as NoShowConfig['feeMode'],
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              <option value="keep_deposit">Keep the deposit the client already paid</option>
              <option value="charge_percent">Take a share of the visit total</option>
              <option value="charge_hold">Take the whole card hold</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              {policy.feeMode === 'keep_deposit'
                ? 'The studio keeps the money already paid. Nothing new is charged.'
                : policy.feeMode === 'charge_percent'
                  ? 'The fee is a share of the visit total. Money already paid comes first, then the card hold.'
                  : 'The studio charges the full amount held on the card at booking.'}
            </p>
          </div>

          {policy.feeMode === 'charge_percent' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fee Share Of The Visit (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={policy.feePercent}
                onChange={(e) =>
                  setPolicy({ ...policy, feePercent: Number(e.target.value) || 0 })
                }
                className="w-full max-w-[10rem] px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
            </div>
          )}

          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={policy.lateCancelKeepsDeposit}
              onChange={(e) =>
                setPolicy({ ...policy, lateCancelKeepsDeposit: e.target.checked })
              }
            />
            <span>
              A late cancellation keeps the deposit.
              <span className="block text-[11px] text-slate-500">
                When this is off, a client who cancels inside the window gets the money back.
              </span>
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Note Shown To The Client
            </label>
            <textarea
              rows={3}
              value={policy.policyNote}
              onChange={(e) => setPolicy({ ...policy, policyNote: e.target.value })}
              placeholder="Please tell us 24 hours before your visit. A missed visit keeps the deposit."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              This note shows on the client&apos;s own booking page.
            </p>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Worked Example</h3>
          <p className="text-xs text-slate-500">
            A visit of {formatCurrencyCents(SAMPLE_TOTAL_CENTS, currency)}.
          </p>

          {[
            {
              label: `Client paid a deposit (${formatCurrencyCents(depositCents, currency)})`,
              decision: withDeposit,
            },
            {
              label: 'Card holds the full total',
              decision: withHold,
            },
            {
              label: 'Nothing paid and no card held',
              decision: withNothing,
            },
          ].map((row) => (
            <div key={row.label} className="border border-slate-200 rounded-md p-3 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-slate-800">{row.label}</p>
                <p className="text-xs font-semibold text-slate-900">
                  {formatCurrencyCents(row.decision.feeCents, currency)}
                </p>
              </div>
              <p className="text-[11px] text-slate-600">{row.decision.note}</p>
              {row.decision.dueCents > 0 && (
                <p className="text-[11px] text-amber-700">
                  Collect {formatCurrencyCents(row.decision.dueCents, currency)} in person.
                </p>
              )}
            </div>
          ))}

          <p className="text-[11px] text-slate-500">
            A card hold is charged only for the fee. The rest of the hold goes back to the
            client.
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Client Page</h3>
          <p className="text-xs text-slate-500">
            A client opens <span className="font-medium">/client</span>, types their email,
            and gets a sign-in link. The page lists every visit, every dog and the money
            paid or owed.
          </p>

          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={clientPage.enabled}
              onChange={(e) => setClientPage({ ...clientPage, enabled: e.target.checked })}
            />
            <span>
              Let clients sign in to their own page.
              <span className="block text-[11px] text-slate-500">
                When this is off, the page answers but sends no link.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={clientPage.allowRebook}
              onChange={(e) => setClientPage({ ...clientPage, allowRebook: e.target.checked })}
            />
            <span>Show a Book again button on the client page.</span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sign-in Link Life (Minutes)
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              value={clientPage.linkExpiryMinutes}
              onChange={(e) =>
                setClientPage({
                  ...clientPage,
                  linkExpiryMinutes: Math.min(1440, Math.max(5, Number(e.target.value) || 30)),
                })
              }
              className="w-full max-w-[10rem] px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
        </section>
      </div>
    </form>
  );
}
