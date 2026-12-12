'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Download, Loader2, Mail, Trash2, Users } from 'lucide-react';
import type { AlertConfig, SiteSettingsData } from '../../lib/types.ts';

/**
 * Owner alerts and the client data tools.
 * Alerts go to one mailbox. The client cards below export or erase one person.
 */

function normalize(raw: unknown): AlertConfig {
  const value = (raw ?? {}) as Partial<AlertConfig>;
  const threshold = Number(value.errorThresholdPerHour);
  return {
    enabled: Boolean(value.enabled),
    email: typeof value.email === 'string' ? value.email : '',
    onPaymentFailure: value.onPaymentFailure ?? true,
    onWebhookFailure: value.onWebhookFailure ?? true,
    onErrorSpike: value.onErrorSpike ?? true,
    errorThresholdPerHour:
      Number.isFinite(threshold) && threshold >= 1 ? Math.round(threshold) : 10,
    dailyDigest: Boolean(value.dailyDigest),
  };
}

interface ClientRow {
  id: number;
  fullName: string;
  email: string;
  phone: string;
}

export default function AlertsPrivacyTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}) {
  const [alerts, setAlerts] = useState<AlertConfig>(() => normalize(settings.alertConfig));
  const [saved, setSaved] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [testError, setTestError] = useState('');
  const [errorsLastHour, setErrorsLastHour] = useState<number | null>(null);

  const [clients, setClients] = useState<ClientRow[]>([]);
  const [clientId, setClientId] = useState('');
  const [clientMessage, setClientMessage] = useState('');
  const [clientError, setClientError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [confirmErase, setConfirmErase] = useState(false);

  const loadClients = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as { clients?: ClientRow[] };
      setClients(json.clients ?? []);
    } catch {
      // The list stays empty, and the select says so.
    }
  }, [bearerToken]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${bearerToken}` },
    })
      .then(async (res) => (res.ok ? ((await res.json()) as { clients?: ClientRow[] }) : null))
      .then((json) => {
        if (active && json) setClients(json.clients ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [bearerToken]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/alerts', { headers: { Authorization: `Bearer ${bearerToken}` } })
      .then(async (res) => (res.ok ? ((await res.json()) as { errorsLastHour?: number }) : null))
      .then((json) => {
        if (active && json) setErrorsLastHour(Number(json.errorsLastHour ?? 0));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [bearerToken]);

  async function saveAlerts() {
    setSaving(true);
    setSaved('');
    setSaveError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ kind: 'settings', settings: { alertConfig: alerts } }),
      });
      const json = (await res.json()) as { settings?: SiteSettingsData; error?: string };
      if (!res.ok || !json.settings) {
        setSaveError(json.error ?? 'Could not save the alert settings.');
        return;
      }
      onSettingsUpdated(json.settings);
      setSaved('Saved the alert settings.');
    } catch {
      setSaveError('Network error while saving the alert settings.');
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestMessage('');
    setTestError('');
    try {
      const res = await fetch('/api/admin/alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setTestError(json.error ?? 'The test alert did not go out.');
        return;
      }
      setTestMessage(json.message ?? 'Test alert sent.');
    } catch {
      setTestError('Network error while sending the test alert.');
    } finally {
      setTesting(false);
    }
  }

  async function downloadClient(format: 'json' | 'csv') {
    if (!clientId) {
      setClientError('Pick a client first.');
      return;
    }
    setBusy(true);
    setClientMessage('');
    setClientError('');
    try {
      const res = await fetch(
        `/api/admin/clients/export?clientId=${encodeURIComponent(clientId)}&format=${format}`,
        { headers: { Authorization: `Bearer ${bearerToken}` } },
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setClientError(json.error ?? 'Could not build the file.');
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const fileName = match?.[1] ?? `firegroom-client-${clientId}.${format}`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setClientMessage(`Saved ${fileName} (${Math.max(1, Math.round(blob.size / 1024))} KB).`);
    } catch {
      setClientError('Network error while building the client file.');
    } finally {
      setBusy(false);
    }
  }

  async function eraseClient() {
    if (!clientId) {
      setClientError('Pick a client first.');
      return;
    }
    setBusy(true);
    setClientMessage('');
    setClientError('');
    try {
      const res = await fetch('/api/admin/clients/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ clientId: Number(clientId), erase: true, confirmName }),
      });
      const json = (await res.json()) as {
        counts?: Record<string, number>;
        error?: string;
      };
      if (!res.ok) {
        setClientError(json.error ?? 'The erase did not run.');
        return;
      }
      const counts = json.counts ?? {};
      setClientMessage(
        `Erased the client: ${counts['bookings'] ?? 0} bookings, ${counts['dogs'] ?? 0} dogs, ${
          counts['notifications'] ?? 0
        } messages, ${counts['reviews'] ?? 0} reviews, ${counts['credits'] ?? 0} credits.`,
      );
      setConfirmErase(false);
      setConfirmName('');
      setClientId('');
      await loadClients();
    } catch {
      setClientError('Network error while erasing the client.');
    } finally {
      setBusy(false);
    }
  }

  const toggle = (field: keyof AlertConfig) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setAlerts((prev) => ({ ...prev, [field]: event.target.checked }));

  return (
    <div className="space-y-6 max-w-4xl">
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <BellRing className="w-4 h-4 text-slate-400 mt-0.5" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Owner alerts
            </p>
            <p className="text-xs text-slate-500">
              One email tells the studio when a payment fails to save, a webhook breaks, or the
              error log fills up. Each problem sends at most one alert every ten minutes.
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={alerts.enabled}
            onChange={toggle('enabled')}
            className="h-3.5 w-3.5"
          />
          Send alerts to the studio
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-500">Address that gets alerts</span>
          <div className="flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="email"
              value={alerts.email}
              onChange={(event) => setAlerts((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="owner@studio.com"
              className="w-full max-w-sm px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
        </label>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={alerts.onPaymentFailure}
              onChange={toggle('onPaymentFailure')}
              className="h-3.5 w-3.5"
            />
            A payment fails to complete
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={alerts.onWebhookFailure}
              onChange={toggle('onWebhookFailure')}
              className="h-3.5 w-3.5"
            />
            A gateway message is not saved
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={alerts.onErrorSpike}
              onChange={toggle('onErrorSpike')}
              className="h-3.5 w-3.5"
            />
            Errors pass the hourly limit
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-500">Errors in one hour</span>
          <input
            type="number"
            min={1}
            max={500}
            value={alerts.errorThresholdPerHour}
            onChange={(event) =>
              setAlerts((prev) => ({
                ...prev,
                errorThresholdPerHour: Number(event.target.value) || 1,
              }))
            }
            className="w-24 px-3 py-2 text-xs border border-slate-200 rounded-md"
          />
          <span className="block text-[11px] text-slate-500">
            The last hour holds {errorsLastHour === null ? 'a number we could not read' : `${errorsLastHour} errors`}.
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void saveAlerts()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save alert settings
          </button>
          <button
            type="button"
            onClick={() => void sendTest()}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Send test alert
          </button>
        </div>

        {saved && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {saved}
          </p>
        )}
        {saveError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {saveError}
          </p>
        )}
        {testMessage && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {testMessage}
          </p>
        )}
        {testError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {testError}
          </p>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <Users className="w-4 h-4 text-slate-400 mt-0.5" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Client data
            </p>
            <p className="text-xs text-slate-500">
              Download or erase every record for one client: the person, dogs, bookings, messages,
              reviews and credits. An erase writes a line to the audit log and cannot be undone.
            </p>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold text-slate-500">Client</span>
          <select
            value={clientId}
            onChange={(event) => {
              setClientId(event.target.value);
              setConfirmErase(false);
              setConfirmName('');
              setClientMessage('');
              setClientError('');
            }}
            className="w-full max-w-md px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
          >
            <option value="">Pick a client</option>
            {clients.map((client) => (
              <option key={client.id} value={String(client.id)}>
                {client.fullName} ({client.email})
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadClient('json')}
            disabled={busy || !clientId}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download JSON
          </button>
          <button
            type="button"
            onClick={() => void downloadClient('csv')}
            disabled={busy || !clientId}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={() => setConfirmErase(true)}
            disabled={busy || !clientId}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 rounded-md disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Erase this client
          </button>
        </div>

        {confirmErase && (
          <div className="border border-red-200 bg-red-50 rounded-md p-3 space-y-2">
            <p className="text-xs font-semibold text-red-700 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              This removes the client for good. Type the full name to confirm.
            </p>
            <input
              value={confirmName}
              onChange={(event) => setConfirmName(event.target.value)}
              placeholder="Full name"
              className="w-full max-w-sm px-3 py-2 text-xs border border-red-200 rounded-md bg-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void eraseClient()}
                disabled={busy || !confirmName.trim()}
                className="px-3 py-2 text-xs font-semibold text-white bg-red-600 rounded-md disabled:opacity-50"
              >
                Erase now
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmErase(false);
                  setConfirmName('');
                }}
                className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {clientMessage && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {clientMessage}
          </p>
        )}
        {clientError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {clientError}
          </p>
        )}
      </section>
    </div>
  );
}
