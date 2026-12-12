'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';

interface TwoFactorStatus {
  hasAccount: boolean;
  enabled: boolean;
  email: string;
}

interface SetupPayload {
  secret: string;
  formattedSecret: string;
  otpauthUrl: string;
}

export default function SecurityTab({ bearerToken }: { bearerToken: string }) {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [setup, setSetup] = useState<SetupPayload | null>(null);
  const [setupCode, setSetupCode] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [showDisable, setShowDisable] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // One-use codes that replace the 6-digit code when the phone is lost.
  const [recoveryRemaining, setRecoveryRemaining] = useState<number | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [recoveryCopied, setRecoveryCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/2fa', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) {
        setLoadError('Could not read the sign-in security settings. Sign in again.');
        return;
      }
      setStatus((await res.json()) as TwoFactorStatus);
      setLoadError('');
    } catch {
      setLoadError('Network error while loading sign-in security.');
    } finally {
      setLoading(false);
    }
  }, [bearerToken]);

  async function createRecoveryCodes() {
    setBusy('recovery');
    setError('');
    setMessage('');
    setRecoveryCopied(false);
    try {
      const res = await fetch('/api/admin/recovery', {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        codes?: string[];
        error?: string;
      };
      if (!res.ok || !json.codes) {
        setError(json.error || 'Could not make the recovery codes.');
        return;
      }
      setRecoveryCodes(json.codes);
      setRecoveryRemaining(json.codes.length);
      setMessage('New recovery codes made. The old codes no longer work.');
    } catch {
      setError('Network error while making the recovery codes.');
    } finally {
      setBusy('');
    }
  }

  async function copyRecoveryCodes() {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setRecoveryCopied(true);
    } catch {
      setError('Copy did not work. Write the codes down by hand.');
    }
  }

  useEffect(() => {
    let active = true;
    // The count of unused recovery codes.
    fetch('/api/admin/recovery', { headers: { Authorization: `Bearer ${bearerToken}` } })
      .then(async (res) => (res.ok ? ((await res.json()) as { remaining?: number }) : null))
      .then((json) => {
        if (active && json) setRecoveryRemaining(Number(json.remaining ?? 0));
      })
      .catch(() => {
        // The main card already reports a network problem.
      });
    fetch('/api/admin/2fa', { headers: { Authorization: `Bearer ${bearerToken}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error('unauthorised');
        return (await res.json()) as TwoFactorStatus;
      })
      .then((json) => {
        if (active) {
          setStatus(json);
          setLoadError('');
        }
      })
      .catch(() => {
        if (active) setLoadError('Could not read the sign-in security settings. Sign in again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bearerToken]);

  async function startSetup() {
    setBusy('start');
    setError('');
    setMessage('');
    setCopied(false);
    try {
      const res = await fetch('/api/admin/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` },
        body: JSON.stringify({ action: 'start' }),
      });
      const json = (await res.json().catch(() => ({}))) as SetupPayload & { error?: string };
      if (!res.ok || !json.secret) {
        setError(json.error || 'Could not start the setup.');
        return;
      }
      setSetup({
        secret: json.secret,
        formattedSecret: json.formattedSecret,
        otpauthUrl: json.otpauthUrl,
      });
      setSetupCode('');
    } catch {
      setError('Network error while starting the setup.');
    } finally {
      setBusy('');
    }
  }

  async function confirmSetup() {
    if (!setup) return;
    if (!/^\d{6}$/.test(setupCode)) {
      setError('Type the 6-digit code from the app.');
      return;
    }
    if (!setupPassword) {
      setError('Type your admin password. It proves the change comes from you.');
      return;
    }
    setBusy('confirm');
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/admin/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` },
        body: JSON.stringify({
          action: 'enable',
          secret: setup.secret,
          code: setupCode,
          password: setupPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not turn two-factor on.');
        return;
      }
      setSetup(null);
      setSetupCode('');
      setSetupPassword('');
      setMessage('Two-factor sign-in is on. The next sign-in asks for a code.');
      await load();
    } catch {
      setError('Network error while saving two-factor.');
    } finally {
      setBusy('');
    }
  }

  async function disableTwoFactor() {
    if (!/^\d{6}$/.test(disableCode)) {
      setError('Type the current 6-digit code from the app.');
      return;
    }
    if (!disablePassword) {
      setError('Type your admin password.');
      return;
    }
    setBusy('disable');
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/admin/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` },
        body: JSON.stringify({
          action: 'disable',
          password: disablePassword,
          code: disableCode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not turn two-factor off.');
        return;
      }
      setShowDisable(false);
      setDisablePassword('');
      setDisableCode('');
      setMessage('Two-factor sign-in is off. A password alone signs in now.');
      await load();
    } catch {
      setError('Network error while turning two-factor off.');
    } finally {
      setBusy('');
    }
  }

  async function copySecret() {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.formattedSecret);
      setCopied(true);
    } catch {
      setError('Copy did not work. Select the code and copy it by hand.');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500 p-6">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading sign-in security…
      </div>
    );
  }

  const enabled = Boolean(status?.enabled);
  const hasAccount = Boolean(status?.hasAccount);

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-semibold text-slate-900">Sign-In Security</h2>
        <p className="text-xs text-slate-500">
          Two-factor sign-in asks for a second code from your phone after the password. It
          keeps the studio safe when a password leaks.
        </p>
      </div>

      {loadError && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {loadError}
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            {enabled ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5" />
            ) : (
              <ShieldOff className="w-4 h-4 text-slate-400 mt-0.5" />
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Two-factor sign-in
              </p>
              <p className="text-xs text-slate-500">
                {status?.email ? `Account: ${status.email}` : 'Admin account'}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {enabled && <Check className="w-3 h-3" />}
            {enabled ? 'On' : 'Off'}
          </span>
        </div>

        {message && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {error}
          </p>
        )}

        {!hasAccount && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5">
            Two-factor sign-in needs the admin account from the setup wizard. This session
            signs in with the ADMIN_PASSCODE value, so there is no account to protect here.
            Run the setup wizard to claim an admin email and password first.
          </p>
        )}

        {hasAccount && !enabled && !setup && (
          <button
            type="button"
            onClick={() => void startSetup()}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
          >
            {busy === 'start' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Smartphone className="w-3.5 h-3.5" />
            )}
            Set up two-factor
          </button>
        )}

        {hasAccount && !enabled && setup && (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-600">
              Add this code to Google Authenticator, 1Password or Authy, then type the
              6-digit number the app shows.
            </p>
            <div className="flex items-start gap-2">
              <code className="flex-1 font-mono text-sm tracking-wide text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 break-all">
                {setup.formattedSecret}
              </code>
              <button
                type="button"
                onClick={() => void copySecret()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-slate-500">
                Or paste this link into the app
              </p>
              <p className="font-mono text-[11px] text-slate-500 break-all">{setup.otpauthUrl}</p>
            </div>

            <div>
              <label
                htmlFor="totp-setup-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Admin password
              </label>
              <input
                id="totp-setup-password"
                type="password"
                autoComplete="current-password"
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Your password is checked with the code, so a stolen session alone cannot
                turn two-factor on.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <div className="flex-1">
                <label
                  htmlFor="totp-setup-code"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  6-digit code
                </label>
                <input
                  id="totp-setup-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full px-3 py-2 text-sm font-mono tracking-[0.3em] border border-slate-200 rounded-md"
                />
              </div>
              <button
                type="button"
                onClick={() => void confirmSetup()}
                disabled={Boolean(busy)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
              >
                {busy === 'confirm' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                Turn on
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetup(null);
                  setSetupCode('');
                  setSetupPassword('');
                  setError('');
                }}
                disabled={Boolean(busy)}
                className="inline-flex items-center justify-center px-3 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {hasAccount && enabled && (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              Turn it off when you replace your phone and have no backup codes. Your password
              and a current code are both needed.
            </p>
            {!showDisable && (
              <button
                type="button"
                onClick={() => {
                  setShowDisable(true);
                  setError('');
                  setMessage('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Turn off
              </button>
            )}
            {showDisable && (
              <div className="space-y-2">
                <div>
                  <label
                    htmlFor="totp-disable-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Admin password
                  </label>
                  <input
                    id="totp-disable-password"
                    type="password"
                    autoComplete="current-password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label
                    htmlFor="totp-disable-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Current 6-digit code
                  </label>
                  <input
                    id="totp-disable-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full px-3 py-2 text-sm font-mono tracking-[0.3em] border border-slate-200 rounded-md"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void disableTwoFactor()}
                    disabled={Boolean(busy)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50"
                  >
                    {busy === 'disable' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldOff className="w-3.5 h-3.5" />
                    )}
                    Turn off two-factor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDisable(false);
                      setDisablePassword('');
                      setDisableCode('');
                      setError('');
                    }}
                    disabled={Boolean(busy)}
                    className="inline-flex items-center px-3 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
                  >
                    Keep it on
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Recovery codes
            </p>
            <p className="text-xs text-slate-500">
              Each code signs in once in place of the 6-digit code. Keep them away from the
              phone, for example on paper in a drawer.
            </p>
          </div>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
            {recoveryRemaining === null
              ? 'Unknown'
              : `${recoveryRemaining} unused`}
          </span>
        </div>

        {!enabled && (
          <p className="text-xs text-slate-500">
            Turn two-factor sign-in on first. Recovery codes stand in for its code.
          </p>
        )}

        {enabled && (
          <button
            type="button"
            onClick={() => void createRecoveryCodes()}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
          >
            {busy === 'recovery' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            Make new codes
          </button>
        )}

        {recoveryCodes.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-semibold text-red-600">
              These codes show once. Write them down now. Each one works one time.
            </p>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-md p-3">
              {recoveryCodes.map((code) => (
                <span key={code} className="tracking-wide">
                  {code}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void copyRecoveryCodes()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
            >
              {recoveryCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {recoveryCopied ? 'Copied' : 'Copy all codes'}
            </button>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
          If you lose the phone
        </p>
        <p className="text-xs text-slate-500">
          Use a recovery code in the 6-digit field on the sign-in screen. Without a code,
          use &quot;Forgot password?&quot;: a reset from your admin mailbox also turns
          two-factor off, so you can sign in and set it up again.
        </p>
      </section>
    </div>
  );
}
