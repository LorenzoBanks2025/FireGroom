'use client';

import React, { useState } from 'react';
import { BadgeCheck, Loader2, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { LicenceConfig, SiteSettingsData } from '../../lib/types.ts';
import {
  daysLeft,
  licenceBanner,
  licenceStatusLabel,
  readLicenceConfig,
} from '../../lib/licence-rules.ts';

interface UpdateCheck {
  ok: boolean;
  currentVersion: string;
  latestVersion: string | null;
  message: string;
}

export default function LicenceTab({
  settings,
  bearerToken,
  onSettingsUpdated,
}: {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}) {
  const licence = readLicenceConfig(settings.licenceConfig);
  const [draftKey, setDraftKey] = useState('');
  const [updateUrl, setUpdateUrl] = useState(licence.updateUrl);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [update, setUpdate] = useState<UpdateCheck | null>(null);

  const left = daysLeft(licence.expiresAt);

  async function post(body: Record<string, unknown>, label: string) {
    setBusy(label);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/licence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        licence?: LicenceConfig;
        check?: { status: string; reason: string };
        update?: UpdateCheck;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'The licence could not be saved.');
        return;
      }
      if (data.licence) {
        onSettingsUpdated({
          ...settings,
          licenceConfig: { ...readLicenceConfig(data.licence), key: data.licence.key },
        });
      }
      if (data.update) setUpdate(data.update);
      if (data.check) {
        setNotice(
          data.check.status === 'valid'
            ? 'The key is valid. Thank you.'
            : data.check.reason || 'The key did not pass the check.',
        );
      } else if (data.update) {
        setNotice(data.update.message);
      } else {
        setNotice('Saved.');
      }
      setDraftKey('');
    } catch {
      setError('Network error. Try again.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Licence</h2>
        <p className="text-sm text-slate-500">
          One licence covers one studio install. The check runs offline on this server.
          A missing or expired key never stops the studio from working.
        </p>
      </div>

      <div
        className={`rounded-lg border p-4 ${
          licence.status === 'valid' && !licenceBanner(licence)
            ? 'border-emerald-200 bg-emerald-50'
            : 'border-amber-200 bg-amber-50'
        }`}
      >
        <div className="flex items-start gap-2">
          {licence.status === 'valid' && !licenceBanner(licence) ? (
            <BadgeCheck className="w-5 h-5 text-emerald-600 mt-0.5" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-amber-600 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              {licenceStatusLabel(licence.status)}
              {licence.licensee ? ` · ${licence.licensee}` : ''}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              {licenceBanner(licence) || 'This install holds a valid licence.'}
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-xs text-slate-600">
              <span>Plan: {licence.plan || 'not set'}</span>
              <span>
                Ends:{' '}
                {licence.expiresAt
                  ? `${licence.expiresAt.slice(0, 10)}${left !== null ? ` (${left} days left)` : ''}`
                  : 'no end date'}
              </span>
              <span>Checked: {licence.checkedAt ? licence.checkedAt.slice(0, 16).replace('T', ' ') : 'never'}</span>
            </div>
          </div>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold">Licence key</h3>
        <p className="text-xs text-slate-500">
          Paste the key you were sent. The key is checked here and needs no internet.
        </p>
        <textarea
          value={draftKey}
          onChange={(event) => setDraftKey(event.target.value)}
          rows={3}
          spellCheck={false}
          placeholder="FG1.…"
          className="w-full font-mono text-xs border border-slate-200 rounded-md p-2.5 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy !== '' || draftKey.trim() === ''}
            onClick={() => post({ key: draftKey.trim(), updateUrl }, 'save')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md disabled:opacity-50"
          >
            {busy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BadgeCheck className="w-3.5 h-3.5" />}
            Check and save
          </button>
          {licence.key && (
            <button
              type="button"
              disabled={busy !== ''}
              onClick={() => post({ removeKey: true }, 'remove')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove key
            </button>
          )}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold">Updates</h3>
        <p className="text-xs text-slate-500">
          Add an address that returns a small JSON file with a version, for example
          {' '}
          <code className="text-[11px]">{'{"version":"2.1.0"}'}</code>. Leave it empty to
          stop the check.
        </p>
        <input
          value={updateUrl}
          onChange={(event) => setUpdateUrl(event.target.value)}
          placeholder="https://example.com/firegroom/latest.json"
          className="w-full text-xs border border-slate-200 rounded-md px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy !== ''}
            onClick={() => post({ updateUrl }, 'url')}
            className="px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busy === 'url' ? 'Saving…' : 'Save address'}
          </button>
          <button
            type="button"
            disabled={busy !== ''}
            onClick={() => post({ action: 'check_updates' }, 'check')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busy === 'check' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Check for updates
          </button>
        </div>
        {update && (
          <p className="text-xs text-slate-600">
            {update.message}
            {update.latestVersion ? ` Latest seen: ${update.latestVersion}.` : ''}
          </p>
        )}
      </section>

      {notice && <p className="text-sm text-emerald-700">{notice}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
