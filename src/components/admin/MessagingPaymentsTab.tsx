'use client';

import React, { useEffect, useState } from 'react';
import { CalendarDays, Check, Copy, RefreshCw, Save } from 'lucide-react';
import type {
  GatewaySetting,
  PaymentGatewayId,
  PaymentTiming,
  SiteSettingsData,
} from '../../lib/types.ts';

interface NotificationLogRow {
  id: number;
  channel: string;
  type: string;
  recipient: string;
  subjectOrPreview: string;
  status: string;
  createdAt: string;
}

interface MessagingPaymentsTabProps {
  mode: 'messaging' | 'payments';
  settings: SiteSettingsData;
  notificationLogs: NotificationLogRow[];
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

const TIMING_HELP: Record<PaymentTiming, string> = {
  pay_now: 'Take money at booking. With a deposit % the client pays part now.',
  authorize: 'Hold the full total on the card at booking, then charge it at pickup.',
  pay_at_pickup: 'Take nothing at booking. The studio charges the full total at pickup.',
};

function money(cents: number): string {
  return `$${(Math.max(0, Math.round(cents)) / 100).toFixed(2)}`;
}

const GATEWAY_ORDER: PaymentGatewayId[] = [
  'stripe',
  'paypal',
  'venmo',
  'cashapp',
  'authorize_net',
  'ach',
];

/** Which secrets each gateway needs. They are saved on the Secrets tab. */
const GATEWAY_KEY_HINT: Record<PaymentGatewayId, string> = {
  stripe: 'Keys: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (System → API Keys & Secrets).',
  paypal: 'Keys: PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET. Venmo runs inside this checkout.',
  venmo: 'Same keys as PayPal. The client picks Venmo on the PayPal page.',
  cashapp: 'Keys: SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID and SQUARE_WEBHOOK_SIGNATURE_KEY.',
  authorize_net:
    'Keys: AUTHORIZE_NET_API_LOGIN_ID, AUTHORIZE_NET_TRANSACTION_KEY and AUTHORIZE_NET_SIGNATURE_KEY.',
  ach: 'Keys: GOCARDLESS_ACCESS_TOKEN and GOCARDLESS_WEBHOOK_SECRET. Scheme is US ACH.',
  pay_at_studio: 'No keys needed. The studio marks the visit paid.',
};

export default function MessagingPaymentsTab({
  mode,
  settings,
  notificationLogs,
  bearerToken,
  onSettingsUpdated,
}: MessagingPaymentsTabProps) {
  const [messaging, setMessaging] = useState(settings.messagingConfig);
  const [calendarSync, setCalendarSync] = useState(settings.calendarSyncConfig);
  const [payments, setPayments] = useState(settings.paymentConfig);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [copiedFeed, setCopiedFeed] = useState(false);
  // Which gateways already hold their keys, so a switch never opens a dead end.
  const [keyStatus, setKeyStatus] = useState<Record<string, boolean> | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let live = true;
    fetch('/api/admin/gateways/status', {
      headers: { Authorization: `Bearer ${bearerToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { gateways?: Record<string, boolean> } | null) => {
        if (live && data?.gateways) setKeyStatus(data.gateways);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [bearerToken]);

  // The feed address is public but unguessable, so only the studio can read it.
  function makeFeedToken() {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setCalendarSync((prev) => ({ ...prev, feedToken: token }));
    setCopiedFeed(false);
  }

  async function copyFeedUrl() {
    if (!calendarSync.feedToken) return;
    const path = `/api/calendar/${calendarSync.feedToken}.ics`;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopiedFeed(true);
    } catch {
      setCopiedFeed(false);
    }
  }

  /** Gateways that are switched on but have no keys saved. */
  const enabledWithoutKeys = GATEWAY_ORDER.filter(
    (id) => payments.gateways[id]?.enabled && keyStatus && keyStatus[id] === false,
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    // A gateway without keys would fail for every client, so stop the save.
    if (mode === 'payments' && enabledWithoutKeys.length > 0) {
      setSaved('');
      setErrorMessage(
        `Add the keys first for: ${enabledWithoutKeys.join(', ')}. They are on System → API Keys & Secrets.`,
      );
      return;
    }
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
          settings:
            mode === 'messaging'
              ? { messagingConfig: messaging, calendarSyncConfig: calendarSync }
              : { paymentConfig: payments },
        }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        onSettingsUpdated(data.settings);
        setSaved(
          mode === 'messaging'
            ? 'Saved SMS, email, reminder and calendar feed settings.'
            : 'Saved payment gateway settings.',
        );
      } else {
        setErrorMessage(
          typeof data?.error === 'string' ? data.error : 'The settings were not saved.',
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
            {mode === 'messaging'
              ? 'Transactional Email, SMS Reminders & Calendar Sync'
              : 'Payment Gateways (Cards, Wallets & ACH)'}
          </h2>
          <p className="text-xs text-slate-500">
            {mode === 'messaging'
              ? 'Confirmation SMS and email, the automatic reminder, and the studio calendar feed.'
              : 'Every online method opens the provider\u2019s own secure page at booking. The client enters the card or bank details there, never here. The keys come from API Keys & Secrets.'}
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      {errorMessage && mode === 'payments' && (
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

      {mode === 'messaging' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* SMS & Reminders */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Transactional SMS & Automated Reminders
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SMS Provider
                  </label>
                  <input
                    type="text"
                    readOnly
                    value="Twilio (only supported provider)"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-slate-50 text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sender Number
                  </label>
                  <input
                    type="text"
                    value={messaging.smsFromNumber}
                    onChange={(e) =>
                      setMessaging({ ...messaging, smsFromNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={messaging.sendSmsOnBookingConfirm}
                    onChange={(e) =>
                      setMessaging({
                        ...messaging,
                        sendSmsOnBookingConfirm: e.target.checked,
                      })
                    }
                  />
                  Send instant SMS notification when a booking is confirmed
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={messaging.autoReminderEnabled}
                    onChange={(e) =>
                      setMessaging({
                        ...messaging,
                        autoReminderEnabled: e.target.checked,
                      })
                    }
                  />
                  Send automated SMS reminder before upcoming appointments
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reminder Lead Time (Hours Before Visit)
                </label>
                <select
                  value={messaging.reminderLeadHours}
                  onChange={(e) =>
                    setMessaging({
                      ...messaging,
                      reminderLeadHours: Number(e.target.value),
                    })
                  }
                  className="w-full max-w-xs px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value={2}>2 hours before</option>
                  <option value={12}>12 hours before</option>
                  <option value={24}>24 hours before</option>
                  <option value={48}>48 hours before</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirmation SMS Template
                </label>
                <textarea
                  rows={2}
                  value={messaging.confirmSmsTemplate}
                  onChange={(e) =>
                    setMessaging({ ...messaging, confirmSmsTemplate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Upcoming Reminder SMS Template
                </label>
                <textarea
                  rows={2}
                  value={messaging.reminderSmsTemplate}
                  onChange={(e) =>
                    setMessaging({ ...messaging, reminderSmsTemplate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
                />
              </div>
            </section>

            {/* Transactional Email & Calendar Sync */}
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Transactional Email
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Provider
                    </label>
                    <input
                      type="text"
                      readOnly
                      value="Resend (only supported provider)"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-slate-50 text-slate-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      From Email
                    </label>
                    <input
                      type="email"
                      value={messaging.fromEmail}
                      onChange={(e) =>
                        setMessaging({ ...messaging, fromEmail: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={messaging.sendEmailOnBookingConfirm}
                    onChange={(e) =>
                      setMessaging({
                        ...messaging,
                        sendEmailOnBookingConfirm: e.target.checked,
                      })
                    }
                  />
                  Send transactional email receipt & .ics calendar invite on confirmation
                </label>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Studio Calendar Feed
                </h3>
                <p className="text-xs text-slate-500">
                  Subscribe to this private address in Google Calendar or Outlook. It lists
                  every booking, so the studio calendar stays in step with the app.
                </p>

                {calendarSync.feedToken ? (
                  <div className="space-y-2">
                    <code className="block font-mono text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 break-all">
                      /api/calendar/{calendarSync.feedToken}.ics
                    </code>
                    <p className="text-[11px] text-slate-500">
                      Add your studio address in front of that path.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyFeedUrl()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        {copiedFeed ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedFeed ? 'Copied' : 'Copy full link'}
                      </button>
                      <button
                        type="button"
                        onClick={makeFeedToken}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Make a new link
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      A new link stops the old one. Press Save Configuration to keep it.
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={makeFeedToken}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md"
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    Create feed link
                  </button>
                )}

                <label className="flex items-center gap-2 text-xs text-slate-700 border-t border-slate-100 pt-3">
                  <input
                    type="checkbox"
                    checked={calendarSync.includeClientNotes}
                    onChange={(e) =>
                      setCalendarSync({
                        ...calendarSync,
                        includeClientNotes: e.target.checked,
                      })
                    }
                  />
                  Include the client name, phone and notes in the feed
                </label>
              </section>
            </div>
          </div>

          {/* Real Outbound Notification Dispatch Log */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Outbound SMS & Email Dispatch Log
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4">Channel</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Recipient</th>
                    <th className="py-2 pr-4">Message / Subject</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {notificationLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 uppercase font-semibold">{log.channel}</td>
                      <td className="py-2.5 pr-4 capitalize">{log.type.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 pr-4 font-mono">{log.recipient}</td>
                      <td className="py-2.5 pr-4 text-slate-700">{log.subjectOrPreview}</td>
                      <td
                        className={`py-2.5 font-semibold capitalize ${
                          log.status === 'sent'
                            ? 'text-emerald-700'
                            : log.status === 'failed'
                              ? 'text-red-600'
                              : 'text-slate-500'
                        }`}
                      >
                        {log.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 max-w-xl space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                When the studio takes the money
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                This rule applies to every online booking.
              </p>
            </div>

            {(() => {
              const timing: PaymentTiming = payments.paymentTiming ?? 'pay_now';
              const percent = Math.min(
                100,
                Math.max(0, Math.round(Number(payments.depositPercent) || 0)),
              );
              const sample = 10_000;
              const nowCents =
                timing === 'pay_now'
                  ? percent > 0 && percent < 100
                    ? Math.round((sample * percent) / 100)
                    : sample
                  : 0;

              return (
                <>
                  <select
                    value={timing}
                    onChange={(e) =>
                      setPayments({
                        ...payments,
                        paymentTiming: e.target.value as PaymentTiming,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                  >
                    <option value="pay_now">Charge at booking (deposit or full)</option>
                    <option value="authorize">
                      Hold the full total at booking, charge at pickup
                    </option>
                    <option value="pay_at_pickup">
                      Charge nothing now, take the full total at pickup
                    </option>
                  </select>
                  <p className="text-[11px] text-slate-600">{TIMING_HELP[timing]}</p>

                  {timing === 'pay_now' ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Deposit share of the total (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={payments.depositPercent}
                        onChange={(e) =>
                          setPayments({
                            ...payments,
                            depositPercent: Math.min(
                              100,
                              Math.max(0, Number(e.target.value) || 0),
                            ),
                          })
                        }
                        className="w-32 px-3 py-2 text-sm border border-slate-200 rounded-md tabular-nums"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        0 charges the full total at booking. 1 to 99 charges that share
                        now and leaves the rest for pickup.
                      </p>
                    </div>
                  ) : null}

                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                    {timing === 'authorize'
                      ? `On a ${money(sample)} visit: ${money(sample)} is held on the card at booking and charged at pickup.`
                      : timing === 'pay_at_pickup'
                        ? `On a ${money(sample)} visit: nothing at booking, ${money(sample)} at pickup.`
                        : `On a ${money(sample)} visit: ${money(nowCents)} at booking, ${money(sample - nowCents)} at pickup.`}
                  </p>

                  <p className="text-[11px] text-slate-500">
                    A hold needs a method that can hold money: Stripe, PayPal, Venmo
                    and Authorize.net. Square (Cash App) and GoCardless (ACH) cannot
                    hold, so those bookings show nothing now and the studio charges
                    at pickup.
                  </p>
                </>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {GATEWAY_ORDER.map((gid) => {
              const gw = payments.gateways[gid];
              return (
                <section
                  key={gid}
                  className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{gw.label}</h3>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={gw.enabled}
                        onChange={(e) =>
                          setPayments({
                            ...payments,
                            gateways: {
                              ...payments.gateways,
                              [gid]: { ...gw, enabled: e.target.checked },
                            },
                          })
                        }
                      />
                      Enabled
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Mode
                    </label>
                    <select
                      value={gw.mode}
                      onChange={(e) =>
                        setPayments({
                          ...payments,
                          gateways: {
                            ...payments.gateways,
                            [gid]: { ...gw, mode: e.target.value as GatewaySetting['mode'] },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    >
                      <option value="live">Live</option>
                      <option value="sandbox">Sandbox / test</option>
                    </select>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    {GATEWAY_KEY_HINT[gid] ?? 'Keys live under System \u2192 API Keys & Secrets.'}
                  </p>

                  {keyStatus && gw.enabled && keyStatus[gid] === false ? (
                    <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                      No keys saved. Bookings with this method fail. Add the keys first,
                      then switch it on.
                    </p>
                  ) : keyStatus && gw.enabled && keyStatus[gid] ? (
                    <p className="text-[11px] font-semibold text-emerald-700">Keys saved.</p>
                  ) : null}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Checkout Instructions
                    </label>
                    <input
                      type="text"
                      value={gw.instructions}
                      onChange={(e) =>
                        setPayments({
                          ...payments,
                          gateways: {
                            ...payments.gateways,
                            [gid]: { ...gw, instructions: e.target.value },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded"
                    />
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </form>
  );
}
