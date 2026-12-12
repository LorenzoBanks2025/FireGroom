'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Save,
  ShieldAlert,
  CreditCard,
  Trash2,
} from 'lucide-react';

interface SecretRow {
  name: string;
  label: string;
  group: string;
  source: 'environment' | 'database' | 'missing';
  hint: string | null;
  required: boolean;
  docsUrl: string;
  help: string;
}

interface SecretsPayload {
  encryptionReady: boolean;
  secrets: SecretRow[];
}

const GROUP_ORDER = ['Email', 'SMS', 'Payments', 'Platform'];

const GROUP_BLURB: Record<string, string> = {
  Email: 'Sends booking confirmations and password reset links.',
  SMS: 'Sends booking confirmations, reminders and cancellation texts.',
  Payments: 'Takes card payments with Stripe Checkout.',
  Platform: 'Signs admin sessions and protects saved keys.',
};

function statusLabel(row: SecretRow): string {
  if (row.source === 'environment') return 'Set in environment';
  if (row.source === 'database') return 'Saved in app';
  return 'Not set';
}

export default function SecretsTab({
  bearerToken,
  onNotify,
}: {
  bearerToken?: string;
  onNotify?: (message: string, kind?: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<SecretsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [busyName, setBusyName] = useState('');
  const [rowMessage, setRowMessage] = useState<Record<string, string>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const token = useMemo(() => {
    if (bearerToken) return bearerToken;
    if (typeof window === 'undefined') return '';
    return (
      window.localStorage.getItem('firegroom_admin_token') ??
      window.localStorage.getItem('adminToken') ??
      ''
    );
  }, [bearerToken]);

  const load = useCallback(async () => {
    if (!token) {
      setLoadError('Admin session token is missing. Sign in again.');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/admin/secrets', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setLoadError('Could not load service keys. Sign in again and retry.');
        return;
      }
      setData((await res.json()) as SecretsPayload);
      setLoadError('');
    } catch {
      setLoadError('Network error while loading service keys.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/secrets', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('unauthorised');
        return (await res.json()) as SecretsPayload;
      })
      .then((json) => {
        if (active) {
          setData(json);
          setLoadError('');
        }
      })
      .catch(() => {
        if (active) setLoadError('Could not load service keys. Sign in again and retry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  function notify(message: string, kind: 'success' | 'error') {
    onNotify?.(message, kind);
  }

  async function saveSecret(row: SecretRow) {
    const value = (drafts[row.name] ?? '').trim();
    if (!value) {
      setRowError((prev) => ({ ...prev, [row.name]: 'Enter a value first.' }));
      return;
    }
    setBusyName(row.name);
    setRowError((prev) => ({ ...prev, [row.name]: '' }));
    setRowMessage((prev) => ({ ...prev, [row.name]: '' }));
    try {
      const res = await fetch('/api/admin/secrets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: row.name, value }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setRowError((prev) => ({ ...prev, [row.name]: json.error || 'Could not save this key.' }));
        return;
      }
      setDrafts((prev) => ({ ...prev, [row.name]: '' }));
      setVisible((prev) => ({ ...prev, [row.name]: false }));
      setRowMessage((prev) => ({ ...prev, [row.name]: 'Saved.' }));
      notify(`${row.label} saved.`, 'success');
      await load();
    } catch {
      setRowError((prev) => ({ ...prev, [row.name]: 'Network error while saving.' }));
    } finally {
      setBusyName('');
    }
  }

  async function clearSecret(row: SecretRow) {
    if (!window.confirm(`Remove the saved value for ${row.label}?`)) return;
    setBusyName(row.name);
    setRowError((prev) => ({ ...prev, [row.name]: '' }));
    setRowMessage((prev) => ({ ...prev, [row.name]: '' }));
    try {
      const res = await fetch(`/api/admin/secrets?name=${encodeURIComponent(row.name)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setRowError((prev) => ({ ...prev, [row.name]: 'Could not clear this key.' }));
        return;
      }
      setRowMessage((prev) => ({ ...prev, [row.name]: 'Cleared.' }));
      notify(`${row.label} cleared.`, 'success');
      await load();
    } catch {
      setRowError((prev) => ({ ...prev, [row.name]: 'Network error while clearing.' }));
    } finally {
      setBusyName('');
    }
  }

  async function runTest(service: 'email' | 'sms' | 'stripe') {
    setTesting(service);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/secrets/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ service, to: testTo.trim() || undefined }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      const ok = res.ok && json.ok !== false;
      setTestResult({
        ok,
        message: json.message || json.error || (ok ? 'Test passed.' : 'Test failed.'),
      });
    } catch {
      setTestResult({ ok: false, message: 'Network error while testing the connection.' });
    } finally {
      setTesting('');
    }
  }

  const grouped = useMemo(() => {
    const rows = data?.secrets ?? [];
    const groups = new Map<string, SecretRow[]>();
    for (const row of rows) {
      const list = groups.get(row.group) ?? [];
      list.push(row);
      groups.set(row.group, list);
    }
    return [...groups.entries()].sort(
      (a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]),
    );
  }, [data]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500 p-6">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading service keys…
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-semibold text-slate-900">Service Keys & Secrets</h2>
        <p className="text-xs text-slate-500">
          Add the keys for email, SMS and payments here. Saved keys are encrypted and used
          by the app straight away. Values set in the server environment win over saved
          values.
        </p>
      </div>

      {data && !data.encryptionReady && (
        <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-4 py-3">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Secure storage is off.</p>
            <p>
              Set <code className="font-mono">SECRET_ENCRYPTION_KEY</code> (or{' '}
              <code className="font-mono">SESSION_SECRET</code>) in the server environment to
              save keys from this screen. Environment values still work without it.
            </p>
          </div>
        </div>
      )}

      {loadError && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {loadError}
        </p>
      )}

      {grouped.map(([group, rows]) => (
        <section key={group} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-slate-400 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {group}
              </p>
              {GROUP_BLURB[group] && (
                <p className="text-xs text-slate-500">{GROUP_BLURB[group]}</p>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {rows.map((row) => {
              const busy = busyName === row.name;
              const isVisible = Boolean(visible[row.name]);
              const disabled = !data?.encryptionReady || busy;
              return (
                <div key={row.name} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      className="text-xs font-semibold text-slate-800"
                      htmlFor={`secret-${row.name}`}
                    >
                      {row.label}
                      {row.required && <span className="text-red-500 ml-1">*</span>}
                    </label>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        row.source === 'missing'
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {row.source !== 'missing' && <Check className="w-3 h-3" />}
                      {statusLabel(row)}
                      {row.hint ? (
                        <span className="font-mono text-slate-400">· …{row.hint}</span>
                      ) : null}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500">{row.help}</p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        id={`secret-${row.name}`}
                        type={isVisible ? 'text' : 'password'}
                        autoComplete="off"
                        spellCheck={false}
                        value={drafts[row.name] ?? ''}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [row.name]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void saveSecret(row);
                          }
                        }}
                        disabled={disabled}
                        placeholder={
                          row.source === 'missing'
                            ? 'Paste the value here'
                            : 'Enter a new value to replace it'
                        }
                        className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-md font-mono disabled:bg-slate-50 disabled:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVisible((prev) => ({ ...prev, [row.name]: !isVisible }))
                        }
                        aria-label={isVisible ? 'Hide value' : 'Show value'}
                        className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700"
                      >
                        {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void saveSecret(row)}
                        disabled={disabled}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => void clearSecret(row)}
                        disabled={busy || row.source !== 'database'}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={row.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-2"
                    >
                      Where to find this key <ExternalLink className="w-3 h-3" />
                    </a>
                    {rowMessage[row.name] && (
                      <span className="text-[11px] font-medium text-emerald-700">
                        {rowMessage[row.name]}
                      </span>
                    )}
                    {rowError[row.name] && (
                      <span className="text-[11px] font-medium text-red-600">
                        {rowError[row.name]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Test connection
          </p>
          <p className="text-xs text-slate-500">
            Send a real test to check the saved keys. Email and SMS need a destination. The
            Stripe test only reads your account balance.
          </p>
        </div>

        <input
          type="text"
          value={testTo}
          onChange={(e) => setTestTo(e.target.value)}
          placeholder="you@studio.com or +15035550100"
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void runTest('email')}
            disabled={Boolean(testing)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
          >
            {testing === 'email' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Mail className="w-3.5 h-3.5" />
            )}
            Test email
          </button>
          <button
            type="button"
            onClick={() => void runTest('sms')}
            disabled={Boolean(testing)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
          >
            {testing === 'sms' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5" />
            )}
            Test SMS
          </button>
          <button
            type="button"
            onClick={() => void runTest('stripe')}
            disabled={Boolean(testing)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
          >
            {testing === 'stripe' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CreditCard className="w-3.5 h-3.5" />
            )}
            Test Stripe
          </button>
        </div>

        {testResult && (
          <p
            role="status"
            className={`text-xs font-medium ${
              testResult.ok ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {testResult.message}
          </p>
        )}
      </section>
    </div>
  );
}
