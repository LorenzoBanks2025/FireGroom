'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, ScrollText } from 'lucide-react';

interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  target: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

function summariseDetail(detail: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(detail ?? {})) {
    if (value === null || value === undefined) continue;
    const text = Array.isArray(value) ? value.join(', ') : String(value);
    if (!text) continue;
    parts.push(`${key}: ${text.slice(0, 80)}`);
    if (parts.length >= 4) break;
  }
  return parts.join(' · ');
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

/** Who changed money, prices or keys, newest first. */
export default function AuditLogTab({ bearerToken }: { bearerToken: string }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/audit', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        entries?: AuditEntry[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? 'Could not read the audit log.');
        return;
      }
      setEntries(json.entries ?? []);
    } catch {
      setError('Network error while reading the audit log.');
    } finally {
      setLoading(false);
    }
  }, [bearerToken]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/audit', { headers: { Authorization: `Bearer ${bearerToken}` } })
      .then(async (res) => (res.ok ? ((await res.json()) as { entries?: AuditEntry[] }) : null))
      .then((json) => {
        if (active && json) setEntries(json.entries ?? []);
      })
      .catch(() => {
        if (active) setError('Network error while reading the audit log.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bearerToken]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ScrollText className="w-4 h-4 text-slate-500 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Audit log</h2>
            <p className="text-xs text-slate-500">
              Each money, price, key and two-factor change is listed here with the admin
              email and the time. Values of keys are never written.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Refresh
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading && entries.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 p-6">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading the audit log…
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700">No changes recorded yet.</p>
            <p className="text-xs text-slate-500 mt-1">
              Save a setting, a price, a key or a refund, then refresh this page.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[10px]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Time</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Admin</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Action</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Target</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap tabular-nums">
                      {formatTime(entry.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{entry.actor}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px]">
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{entry.target || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {summariseDetail(entry.detail) || '—'}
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
