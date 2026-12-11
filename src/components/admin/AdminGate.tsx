'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../../lib/firebase.ts';
import AdminWorkspace from './AdminWorkspace.tsx';
import Preloader from '../ui/Preloader.tsx';
import { adminLogoFontStack, normalizeAdminBranding } from '../../lib/branding.ts';

export default function AdminGate() {
  const [loading, setLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseToken, setFirebaseToken] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);

  const [setupState, setSetupState] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    claimedEmail: string | null;
  }>({ envConfigured: false, claimed: false, claimedEmail: null });

  const [emailInput, setEmailInput] = useState('admin@firegroom.studio');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [brand, setBrand] = useState(normalizeAdminBranding(null));
  const [studioName, setStudioName] = useState('');

  const [mode, setMode] = useState<'signin' | 'forgot' | 'reset'>('signin');
  const [resetToken, setResetToken] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [notice, setNotice] = useState('');

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth');
      if (res.ok) {
        const data = await res.json();
        setSetupState({
          envConfigured: Boolean(data.envConfigured),
          claimed: Boolean(data.claimed),
          claimedEmail: data.claimedEmail ?? null,
        });
        if (data.claimedEmail) {
          setEmailInput(data.claimedEmail);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/public/branding')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setBrand(normalizeAdminBranding(data.branding));
        setStudioName(data.businessName ?? '');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.title = brand.panelName;
  }, [brand.panelName]);

  // A reset link lands on /admin?reset=…&email=…
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('reset');
    if (!token) return;
    /* eslint-disable react-hooks/set-state-in-effect -- the token only exists in the browser, so it cannot seed state during render without a hydration mismatch */
    setMode('reset');
    setResetToken(token);
    const resetEmail = params.get('email');
    if (resetEmail) setEmailInput(resetEmail);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    fetchAuthStatus();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u) {
        const token = await u.getIdToken();
        setFirebaseToken(token);
      } else {
        setFirebaseToken(null);
      }
    });
    return () => unsub();
  }, [fetchAuthStatus]);

  async function handleGoogleLogin() {
    setAuthError('');
    try {
      const cred = await signInWithGoogle();
      const token = await cred.user.getIdToken();
      setFirebaseToken(token);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In could not be completed.',
      );
    }
  }

  async function handleLocalAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (!passwordInput || passwordInput.length < 6) {
      setAuthError('Please enter a password of at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const action = !setupState.envConfigured && !setupState.claimed ? 'claim' : 'login';
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          email: emailInput,
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Sign-in failed.');
        return;
      }
      setSessionToken(data.token);
      setSessionEmail(data.email);
      setPasswordInput('');
      await fetchAuthStatus();
    } catch {
      setAuthError('Network error during sign-in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request_reset', email: forgotEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Could not send the reset link.');
        return;
      }
      setNotice(data.message || 'If that email is registered, a reset link was sent.');
    } catch {
      setAuthError('Network error while sending the reset link.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (newPassword.length < 8) {
      setAuthError('Use a password of at least 8 characters.');
      return;
    }
    if (newPassword !== repeatPassword) {
      setAuthError('The two passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset',
          email: emailInput,
          token: resetToken,
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not save the new password.');
        return;
      }

      // Sign straight in with the new password.
      const loginRes = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', email: emailInput, password: newPassword }),
      });
      const loginData = await loginRes.json();
      if (!loginRes.ok) {
        setAuthError(loginData.error || 'Password saved. Please sign in.');
        setMode('signin');
        return;
      }
      setSessionToken(loginData.token);
      setSessionEmail(loginData.email);
      window.history.replaceState({}, '', '/admin');
    } catch {
      setAuthError('Network error while saving the password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSessionToken(null);
    setSessionEmail(null);
    if (firebaseUser) {
      await logOut();
    }
  }

  const activeBearerToken = sessionToken ?? firebaseToken;
  const activeEmail = sessionEmail ?? firebaseUser?.email ?? null;

  if (loading) {
    return (
      <Preloader
        label="Loading admin access"
        sublabel="Checking sign-in and studio setup."
      />
    );
  }

  if (activeBearerToken) {
    return (
      <AdminWorkspace
        bearerToken={activeBearerToken}
        adminEmail={activeEmail ?? 'Studio Admin'}
        onSignOut={handleSignOut}
      />
    );
  }

  const isFirstRunClaim = !setupState.envConfigured && !setupState.claimed;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center items-center p-4 sm:p-8">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-6">
        <div className="space-y-2">
          <Link href="/" className="text-xs font-medium text-slate-500 hover:text-slate-900">
            ← Back to Public Website
          </Link>
          <div className="flex items-center gap-2.5">
            {brand.logoMode === 'image' && brand.logoImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brand.logoImageUrl}
                alt={brand.logoText || brand.panelName}
                className="max-h-9 w-auto"
              />
            ) : (
              <span
                className="text-xl leading-none"
                style={{
                  fontFamily: adminLogoFontStack(brand.logoFont),
                  color: brand.accentColor,
                  fontWeight: 700,
                }}
              >
                {brand.logoText || studioName || 'Studio'}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {brand.panelName}
          </h1>
          <p className="text-sm text-slate-600">
            {isFirstRunClaim
              ? 'First-run setup: claim your studio administrator password or sign in with Google.'
              : 'Sign in to manage bookings, CMS pages, themes, and studio revenue.'}
          </p>
        </div>

        {mode === 'signin' && (
          <>
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-2.5 px-4 border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              Sign in with Google
            </button>

            <div className="relative flex items-center justify-center">
              <span className="border-t border-slate-200 w-full" />
              <span className="bg-white px-3 text-xs text-slate-400 whitespace-nowrap">
                or studio credentials
              </span>
              <span className="border-t border-slate-200 w-full" />
            </div>
          </>
        )}

        {mode === 'signin' && (
        <form onSubmit={handleLocalAuth} className="space-y-4">
          {!setupState.envConfigured && (
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {isFirstRunClaim ? 'Create Admin Password (min 6 chars)' : 'Admin Password'}
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={6}
              placeholder="Enter password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            />
          </div>

          {authError && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-white rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: brand.accentColor }}
          >
            {submitting
              ? 'Verifying...'
              : isFirstRunClaim
                ? 'Claim Admin Access'
                : 'Sign In to Dashboard'}
          </button>
        </form>
        )}

        {mode === 'signin' && (
          <button
            type="button"
            onClick={() => {
              setMode('forgot');
              setForgotEmail(emailInput);
              setNotice('');
              setAuthError('');
            }}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-4"
          >
            Forgot password?
          </button>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900">Reset admin password</h2>
              <p className="text-xs text-slate-500">
                We email a one-time link. It expires in 60 minutes.
              </p>
            </div>
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Admin Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            {notice && (
              <p role="status" className="text-xs font-medium text-emerald-700">
                {notice}
              </p>
            )}
            {authError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-white rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: brand.accentColor }}
            >
              {submitting ? 'Sending...' : 'Send reset link'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setNotice('');
                setAuthError('');
              }}
              className="w-full text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              Back to sign in
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900">Set a new password</h2>
              <p className="text-xs text-slate-500">
                Use at least 8 characters. You will sign in right away.
              </p>
            </div>
            <div>
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                New Password
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="reset-repeat-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Repeat Password
              </label>
              <input
                id="reset-repeat-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={repeatPassword}
                onChange={(e) => setRepeatPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-white rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: brand.accentColor }}
            >
              {submitting ? 'Saving...' : 'Save password and sign in'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setAuthError('');
                window.history.replaceState({}, '', '/admin');
              }}
              className="w-full text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              Back to sign in
            </button>
          </form>
        )}

        {isFirstRunClaim && (
          <p className="text-xs text-slate-500">
            New deployment?{' '}
            <Link href="/setup" className="font-semibold text-slate-900 underline underline-offset-4">
              Use the guided setup installer
            </Link>
          </p>
        )}

        {(brand.supportEmail || brand.supportUrl) && (
          <p className="text-xs text-slate-400 border-t border-slate-100 pt-4">
            Need help?{' '}
            {brand.supportUrl ? (
              <a href={brand.supportUrl} className="underline underline-offset-4" target="_blank" rel="noreferrer">
                Support centre
              </a>
            ) : null}
            {brand.supportUrl && brand.supportEmail ? ' · ' : null}
            {brand.supportEmail ? (
              <a href={`mailto:${brand.supportEmail}`} className="underline underline-offset-4">
                {brand.supportEmail}
              </a>
            ) : null}
          </p>
        )}
      </div>
    </div>
  );
}
