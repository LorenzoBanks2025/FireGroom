'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../../lib/firebase.ts';
import AdminWorkspace from './AdminWorkspace.tsx';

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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Loading FireGroom Studio Admin...</p>
      </div>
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            FireGroom Studio Admin
          </h1>
          <p className="text-sm text-slate-600">
            {isFirstRunClaim
              ? 'First-run setup: claim your studio administrator password or sign in with Google.'
              : 'Sign in to manage bookings, CMS pages, themes, and studio revenue.'}
          </p>
        </div>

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
            className="w-full py-2.5 px-4 bg-slate-900 text-white rounded-lg text-sm font-semibold hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Verifying...'
              : isFirstRunClaim
                ? 'Claim Admin Access'
                : 'Sign In to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}
