'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  DatabaseBackup,
  Download,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';

interface ErrorRow {
  id: number;
  level: string;
  message: string;
  stack: string;
  route: string;
  method: string;
  digest: string;
  createdAt: string;
}

export default function SystemTab({ bearerToken }: { bearerToken: string }) {
  const [downloading, setDownloading] = useState(false);
  const [backupMessage, setBackupMessage] = useState('');
  const [backupError, setBackupError] = useState('');

  const [errors, setErrors] = useState<ErrorRow[]>([]);
  const [loadingErrors, setLoadingErrors] = useState(true);
  const [errorLoadError, setErrorLoadError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Payments health: which gateways hold keys, and when a webhook last came in.
  const [health, setHealth] = useState<{
    payments?: Record<string, boolean>;
    webhooks?: { lastReceivedAt: string | null };
  } | null>(null);
  const [healthError, setHealthError] = useState('');
  const [loadingHealth, setLoadingHealth] = useState(true);

  const loadHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = (await res.json()) as {
        payments?: Record<string, boolean>;
        webhooks?: { lastReceivedAt: string | null };
      };
      if (!res.ok) {
        setHealthError('The health check answered with an error.');
        setHealth(data);
        return;
      }
      setHealth(data);
      setHealthError('');
    } catch {
      setHealthError('Could not reach the health check.');
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/health', { cache: 'no-store' })
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        setHealth(data as typeof health);
        setHealthError(ok ? '' : 'The health check answered with an error.');
      })
      .catch(() => {
        if (active) setHealthError('Could not reach the health check.');
      })
      .finally(() => {
        if (active) setLoadingHealth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadErrors = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/errors', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) {
        setErrorLoadError('Could not read the error log. Sign in again.');
        return;
      }
      const json = (await res.json()) as { errors?: ErrorRow[] };
      setErrors((json.errors ?? []).slice(0, 100));
      setErrorLoadError('');
    } catch {
      setErrorLoadError('Network error while reading the error log.');
    } finally {
      setLoadingErrors(false);
    }
  }, [bearerToken]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/errors', { headers: { Authorization: `Bearer ${bearerToken}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error('unauthorised');
        return (await res.json()) as { errors?: ErrorRow[] };
      })
      .then((json) => {
        if (!active) return;
        setErrors((json.errors ?? []).slice(0, 100));
        setErrorLoadError('');
      })
      .catch(() => {
        if (active) setErrorLoadError('Could not read the error log. Sign in again.');
      })
      .finally(() => {
        if (active) setLoadingErrors(false);
      });
    return () => {
      active = false;
    };
  }, [bearerToken]);

  async function downloadBackup() {
    setDownloading(true);
    setBackupError('');
    setBackupMessage('');
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) {
        setBackupError('Could not build the backup. Check the server log.');
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const fileName = match?.[1] ?? 'firegroom-backup.json.gz';

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setBackupMessage(`Saved ${fileName} (${Math.max(1, Math.round(blob.size / 1024))} KB).`);
    } catch {
      setBackupError('Network error while building the backup.');
    } finally {
      setDownloading(false);
    }
  }

  async function clearErrors() {
    setClearing(true);
    setErrorLoadError('');
    try {
      const res = await fetch('/api/admin/errors', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) {
        setErrorLoadError('Could not clear the error log.');
        return;
      }
      setErrors([]);
      setConfirmClear(false);
    } catch {
      setErrorLoadError('Network error while clearing the error log.');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <DatabaseBackup className="w-4 h-4 text-slate-400 mt-0.5" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Backup
            </p>
            <p className="text-xs text-slate-500">
              The download holds every studio record: bookings, clients, dogs, services,
              pages, posts, settings, saved keys and uploaded images. Keep a copy off this
              server every week.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void downloadBackup()}
          disabled={downloading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
        >
          {downloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          Download backup
        </button>

        {backupMessage && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {backupMessage}
          </p>
        )}
        {backupError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {backupError}
          </p>
        )}

        <div className="border-t border-slate-100 pt-3 space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-500">Restore a backup file</p>
          <code className="block font-mono text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 break-all">
            npm run backup:restore -- &lt;file.json.gz&gt; --yes
          </code>
          <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            A restore replaces all current studio data. Take a new backup first.
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Payments health
            </p>
            <p className="text-xs text-slate-500">
              A gateway needs its keys before a client can pay with it. The last webhook
              time shows that a provider can reach this app.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoadingHealth(true);
              void loadHealth();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {healthError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {healthError}
          </p>
        )}

        {loadingHealth && !health ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Checking…
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {[
              ['stripe', 'Stripe card'],
              ['paypal', 'PayPal / Venmo'],
              ['cashapp', 'Cash App Pay (Square)'],
              ['authorize_net', 'Authorize.net card'],
              ['ach', 'ACH (GoCardless)'],
            ].map(([id, label]) => {
              const ready = Boolean(health?.payments?.[id]);
              return (
                <li key={id} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                  <span className="text-xs font-medium text-slate-800">{label}</span>
                  <span
                    className={
                      ready
                        ? 'text-[11px] font-semibold text-emerald-700'
                        : 'text-[11px] font-semibold text-red-600'
                    }
                  >
                    {ready ? 'Ready' : 'No keys'}
                  </span>
                </li>
              );
            })}
            <li className="flex items-center justify-between gap-2 py-2 last:pb-0">
              <span className="text-xs font-medium text-slate-800">Last provider webhook</span>
              <span className="text-[11px] text-slate-500">
                {health?.webhooks?.lastReceivedAt
                  ? new Date(health.webhooks.lastReceivedAt).toLocaleString()
                  : 'none yet'}
              </span>
            </li>
          </ul>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-slate-400 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Error log
              </p>
              <p className="text-xs text-slate-500">
                Server errors from the last 90 days. Newest first, up to 100 rows.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadErrors()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            {!confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={errors.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear log
              </button>
            )}
          </div>
        </div>

        {confirmClear && (
          <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded-md px-3 py-2.5">
            <p className="text-xs font-medium text-red-800 flex-1">
              Remove all {errors.length} saved error(s)? This cannot be undone.
            </p>
            <button
              type="button"
              onClick={() => void clearErrors()}
              disabled={clearing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50"
            >
              {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Yes, clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              disabled={clearing}
              className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        )}

        {errorLoadError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {errorLoadError}
          </p>
        )}

        {loadingErrors ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading errors…
          </div>
        ) : errors.length === 0 ? (
          <p className="text-xs text-slate-500">No server errors recorded.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {errors.map((row) => (
              <li key={row.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[11px] text-slate-400">
                    {new Date(row.createdAt).toLocaleString()}
                  </span>
                  {row.method && (
                    <span className="text-[11px] font-mono font-semibold text-slate-600">
                      {row.method}
                    </span>
                  )}
                  {row.route && (
                    <span className="text-[11px] font-mono text-slate-500">{row.route}</span>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-800 break-words">{row.message}</p>
                {row.stack && (
                  <details className="text-[11px] text-slate-500">
                    <summary className="cursor-pointer font-semibold text-slate-500">
                      Stack trace
                    </summary>
                    <pre className="mt-1 font-mono text-[11px] text-slate-500 whitespace-pre-wrap break-all">
                      {row.stack}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
