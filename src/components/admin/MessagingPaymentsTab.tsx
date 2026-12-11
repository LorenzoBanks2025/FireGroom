'use client';

import React, { useState } from 'react';
import { Check, Save } from 'lucide-react';
import type { PaymentGatewayId, SiteSettingsData } from '../../lib/types.ts';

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

const GATEWAY_ORDER: PaymentGatewayId[] = [
  'stripe',
  'paypal',
  'venmo',
  'cashapp',
  'authorize_net',
  'ach',
];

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
            ? 'Saved transactional SMS, email, automated reminder, and calendar sync settings.'
            : 'Saved payment gateway configurations.',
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
              ? 'Configure confirmation SMS alerts, automated appointment reminders, and Google/Outlook sync.'
              : 'Enable and configure Stripe, PayPal, Venmo, Cash App, Authorize.net, and ACH/eCheck.'}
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
                  <select
                    value={messaging.smsProvider}
                    onChange={(e) =>
                      setMessaging({
                        ...messaging,
                        smsProvider: e.target.value as 'twilio' | 'messagebird',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                  >
                    <option value="twilio">Twilio SMS</option>
                    <option value="messagebird">MessageBird</option>
                  </select>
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
                    <select
                      value={messaging.emailProvider}
                      onChange={(e) =>
                        setMessaging({
                          ...messaging,
                          emailProvider: e.target.value as 'resend' | 'sendgrid' | 'smtp',
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
                    >
                      <option value="resend">Resend</option>
                      <option value="sendgrid">SendGrid</option>
                      <option value="smtp">Custom SMTP</option>
                    </select>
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
                  Google & Outlook Calendar Sync
                </h3>
                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={calendarSync.googleEnabled}
                      onChange={(e) =>
                        setCalendarSync({
                          ...calendarSync,
                          googleEnabled: e.target.checked,
                        })
                      }
                    />
                    Enable Google Calendar Sync
                  </label>
                  <input
                    type="text"
                    aria-label="Google Calendar ID"
                    placeholder="studio@firegroom.studio"
                    value={calendarSync.googleCalendarId}
                    onChange={(e) =>
                      setCalendarSync({
                        ...calendarSync,
                        googleCalendarId: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 pt-1">
                    <input
                      type="checkbox"
                      checked={calendarSync.outlookEnabled}
                      onChange={(e) =>
                        setCalendarSync({
                          ...calendarSync,
                          outlookEnabled: e.target.checked,
                        })
                      }
                    />
                    Enable Microsoft Outlook / Office 365 Sync
                  </label>
                  <input
                    type="email"
                    aria-label="Outlook Calendar Email"
                    placeholder="bookings@firegroom.studio"
                    value={calendarSync.outlookCalendarEmail}
                    onChange={(e) =>
                      setCalendarSync({
                        ...calendarSync,
                        outlookCalendarEmail: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </div>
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
                      <td className="py-2.5 font-semibold text-emerald-700 capitalize">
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
          <div className="bg-white border border-slate-200 rounded-lg p-5 max-w-sm">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Booking Deposit Percentage (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={payments.depositPercent}
              onChange={(e) =>
                setPayments({ ...payments, depositPercent: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md tabular-nums"
            />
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
                      Environment Mode
                    </label>
                    <select
                      value={gw.mode}
                      onChange={(e) =>
                        setPayments({
                          ...payments,
                          gateways: {
                            ...payments.gateways,
                            [gid]: {
                              ...gw,
                              mode: e.target.value as 'live' | 'sandbox',
                            },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    >
                      <option value="live">Live Production</option>
                      <option value="sandbox">Sandbox / Test</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Account / Merchant Handle
                    </label>
                    <input
                      type="text"
                      value={gw.accountHandle}
                      onChange={(e) =>
                        setPayments({
                          ...payments,
                          gateways: {
                            ...payments.gateways,
                            [gid]: { ...gw, accountHandle: e.target.value },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
                    />
                  </div>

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
