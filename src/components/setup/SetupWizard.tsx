'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { adminLogoFontStack, DEFAULT_ADMIN_BRANDING, normalizeAdminBranding } from '../../lib/branding.ts';
import type { AdminLogoFont } from '../../lib/types.ts';

const STEPS = [
  { id: 'welcome', label: 'Welcome', hint: 'What this does' },
  { id: 'business', label: 'Studio details', hint: 'Name and contact' },
  { id: 'brand', label: 'Brand', hint: 'Logo and colour' },
  { id: 'admin', label: 'Admin account', hint: 'Your sign-in' },
  { id: 'done', label: 'Finish', hint: 'Go live' },
];

const FONT_OPTIONS: Array<{ value: AdminLogoFont; label: string }> = [
  { value: 'display', label: 'Fraunces' },
  { value: 'serif', label: 'Instrument Serif' },
  { value: 'sans', label: 'Plus Jakarta Sans' },
  { value: 'mono', label: 'JetBrains Mono' },
];

const TIME_ZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Australia/Sydney',
  'UTC',
];

interface Status {
  databaseReady: boolean;
  installed: boolean;
  businessName: string;
  error: string | null;
}

export default function SetupWizard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [businessName, setBusinessName] = useState('');
  const [tagline, setTagline] = useState('Calm, breed-specific canine grooming.');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [timezone, setTimezone] = useState('America/Los_Angeles');
  const [currency, setCurrency] = useState('USD');

  const [branding, setBranding] = useState(normalizeAdminBranding(DEFAULT_ADMIN_BRANDING));
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    fetch('/api/setup', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: Status) => {
        setStatus(data);
        if (data.businessName) setBusinessName(data.businessName);
        if (!data.installed) {
          const guess = window.location.hostname.replace(/^www\./, '');
          setAdminEmail(`admin@${guess}`);
        }
      })
      .catch(() => setStatus({ databaseReady: false, installed: false, businessName: '', error: 'Could not reach the server.' }));
  }, []);

  const progress = useMemo(() => Math.round(((step + 1) / STEPS.length) * 100), [step]);

  function go(next: number) {
    setDirection(next >= step ? 'forward' : 'back');
    setStep(Math.max(0, Math.min(STEPS.length - 1, next)));
    setError('');
  }

  function validate(current: number): string | null {
    if (current === 1) {
      if (businessName.trim().length < 2) return 'Enter the studio name.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid studio email.';
      if (!address.trim()) return 'Enter the studio address.';
      return null;
    }
    if (current === 3) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) return 'Enter a valid admin email.';
      if (adminPassword.length < 8) return 'Use a password of at least 8 characters.';
      if (adminPassword !== confirmPassword) return 'The two passwords do not match.';
      return null;
    }
    return null;
  }

  async function install() {
    const problem = validate(3);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          tagline,
          address,
          phone,
          email,
          timezone,
          currency,
          adminEmail,
          adminPassword,
          branding,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Setup failed.');
        return;
      }
      go(4);
    } catch {
      setError('Network error while saving the setup.');
    } finally {
      setSaving(false);
    }
  }

  if (!status) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 text-slate-600 text-sm gap-3">
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Checking this deployment…
        </div>
      </div>
    );
  }

  if (!status.databaseReady || status.installed) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-4 text-center">
          <h1 className="text-xl font-bold text-slate-900">
            {status.installed ? 'This studio is already set up' : 'Setup cannot start yet'}
          </h1>
          <p className="text-sm text-slate-600">
            {status.installed
              ? 'Sign in to the admin console to change details or branding.'
              : status.error}
          </p>
          <Link
            href={status.installed ? '/admin' : '/'}
            className="inline-block px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg"
          >
            {status.installed ? 'Go to admin sign-in' : 'Back to website'}
          </Link>
        </div>
      </div>
    );
  }

  const accent = branding.accentColor;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              Setup installer
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              {branding.logoText || 'Your studio'} launch wizard
            </h1>
          </div>
          <span className="text-xs tabular-nums text-slate-500">{progress}% done</span>
        </div>

        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Setup progress" className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${progress}%`, backgroundColor: accent }} />
        </div>

        <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STEPS.map((item, index) => {
            const done = index < step;
            const active = index === step;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => index < step && go(index)}
                  disabled={index > step}
                  aria-current={active ? 'step' : undefined}
                  className={`w-full text-left p-2.5 border rounded-lg bg-white disabled:opacity-50 ${active ? 'shadow-sm' : ''}`}
                  style={{ borderColor: active ? accent : '#e2e8f0' }}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className="w-4 h-4 rounded-full grid place-items-center text-[10px] text-white"
                      style={{ backgroundColor: done || active ? accent : '#cbd5e1' }}
                    >
                      {done ? <Check className="w-2.5 h-2.5" /> : index + 1}
                    </span>
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-slate-500 mt-0.5">{item.hint}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div
          key={step}
          className={`bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 ${
            direction === 'forward' ? 'fg-step-forward' : 'fg-step-back'
          }`}
        >
          {step === 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold">Welcome</h2>
              <p className="text-sm text-slate-600">
                This wizard sets the studio name, contact details, console branding and your
                admin sign-in. It takes about two minutes. Demo services, sample clients and
                starter pages are created for you, and you can edit every part later.
              </p>
              <ul className="text-sm text-slate-600 space-y-1.5 list-disc pl-5">
                <li>Studio details and booking contact</li>
                <li>Text or image logo and console accent colour</li>
                <li>Admin email and password</li>
              </ul>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Studio name" id="setup-name">
                <input id="setup-name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={inputClass} placeholder="Willow & Wag" />
              </Field>
              <Field label="Studio email" id="setup-email">
                <input id="setup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="hello@willowandwag.com" />
              </Field>
              <Field label="Phone" id="setup-phone">
                <input id="setup-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} placeholder="(503) 555-0100" />
              </Field>
              <Field label="Currency" id="setup-currency">
                <select id="setup-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
                  {['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD'].map((code) => (
                    <option key={code} value={code}>{code}</option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Address" id="setup-address">
                  <input id="setup-address" value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} placeholder="Street, city, state, postcode" />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Tagline" id="setup-tagline">
                  <input id="setup-tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} className={inputClass} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Time zone" id="setup-tz">
                  <select id="setup-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} className={inputClass}>
                    {TIME_ZONES.map((zone) => (
                      <option key={zone} value={zone}>{zone}</option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Logo type" id="setup-logo-mode">
                  <select
                    id="setup-logo-mode"
                    value={branding.logoMode}
                    onChange={(e) => setBranding({ ...branding, logoMode: e.target.value === 'image' ? 'image' : 'text' })}
                    className={inputClass}
                  >
                    <option value="text">Text logo</option>
                    <option value="image">Image logo (URL)</option>
                  </select>
                </Field>
                <Field label="Logo font" id="setup-logo-font">
                  <select
                    id="setup-logo-font"
                    value={branding.logoFont}
                    onChange={(e) => setBranding({ ...branding, logoFont: e.target.value as AdminLogoFont })}
                    className={inputClass}
                  >
                    {FONT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Logo text" id="setup-logo-text">
                  <input id="setup-logo-text" value={branding.logoText} onChange={(e) => setBranding({ ...branding, logoText: e.target.value })} className={inputClass} style={{ fontFamily: adminLogoFontStack(branding.logoFont) }} />
                </Field>
                <Field label="Logo image URL" id="setup-logo-url">
                  <input id="setup-logo-url" value={branding.logoImageUrl} onChange={(e) => setBranding({ ...branding, logoImageUrl: e.target.value })} className={inputClass} placeholder="/images/logo.png" />
                </Field>
                <Field label="Panel name" id="setup-panel">
                  <input id="setup-panel" value={branding.panelName} onChange={(e) => setBranding({ ...branding, panelName: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Accent colour" id="setup-accent">
                  <div className="flex gap-2">
                    <input id="setup-accent" type="color" value={branding.accentColor} onChange={(e) => setBranding({ ...branding, accentColor: e.target.value })} className="h-9 w-12 border border-slate-200 rounded-md bg-white" />
                    <input aria-label="Accent colour hex" value={branding.accentColor} onChange={(e) => setBranding({ ...branding, accentColor: e.target.value })} className={`${inputClass} font-mono`} />
                  </div>
                </Field>
                <Field label="Support email" id="setup-support">
                  <input id="setup-support" value={branding.supportEmail} onChange={(e) => setBranding({ ...branding, supportEmail: e.target.value })} className={inputClass} placeholder="help@yourbrand.com" />
                </Field>
                <Field label="Console footer note" id="setup-footer">
                  <input id="setup-footer" value={branding.footerNote} onChange={(e) => setBranding({ ...branding, footerNote: e.target.value })} className={inputClass} placeholder="Powered by your brand" />
                </Field>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {branding.logoMode === 'image' && branding.logoImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={branding.logoImageUrl} alt={branding.logoText} className="max-h-9 w-auto" />
                  ) : (
                    <span style={{ fontFamily: adminLogoFontStack(branding.logoFont), color: accent, fontWeight: 700, fontSize: 22 }}>
                      {branding.logoText || 'Your studio'}
                    </span>
                  )}
                </div>
                <span className="px-3 py-1.5 rounded-md text-xs font-semibold text-white" style={{ backgroundColor: accent }}>
                  {branding.panelName || 'Studio Console'}
                </span>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Field label="Admin email" id="setup-admin-email">
                  <input id="setup-admin-email" type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className={inputClass} autoComplete="username" />
                </Field>
              </div>
              <Field label="Admin password" id="setup-admin-password">
                <input id="setup-admin-password" type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className={inputClass} autoComplete="new-password" />
              </Field>
              <Field label="Repeat password" id="setup-admin-confirm">
                <input id="setup-admin-confirm" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} autoComplete="new-password" />
              </Field>
              <p className="sm:col-span-2 text-xs text-slate-500">
                At least 8 characters. You will use this email and password to sign in at /admin.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-center py-4">
              <div className="mx-auto w-12 h-12 rounded-full grid place-items-center text-white" style={{ backgroundColor: accent }}>
                <Check className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-semibold">Setup complete</h2>
              <p className="text-sm text-slate-600">
                {businessName} is ready. Sign in at the admin console with {adminEmail}.
              </p>
              <Link
                href="/admin"
                className="inline-block px-5 py-2.5 text-sm font-semibold text-white rounded-lg"
                style={{ backgroundColor: accent }}
              >
                Open the admin console
              </Link>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          {step < 4 && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => go(step - 1)}
                disabled={step === 0 || saving}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-semibold border border-slate-200 rounded-lg disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </button>

              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    const problem = validate(step);
                    if (problem) {
                      setError(problem);
                      return;
                    }
                    go(step + 1);
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 text-sm font-semibold text-white rounded-lg"
                  style={{ backgroundColor: accent }}
                >
                  Continue <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={install}
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-4 py-2 text-sm font-semibold text-white rounded-lg disabled:opacity-50"
                  style={{ backgroundColor: accent }}
                >
                  {saving ? 'Installing…' : 'Finish setup'}
                </button>
              )}
            </div>
          )}
        </div>

        <p className="text-xs text-slate-500 text-center">
          You can change all of this later in the admin console.
        </p>
      </div>
    </div>
  );
}

const inputClass =
  'w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white text-slate-900';

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}
