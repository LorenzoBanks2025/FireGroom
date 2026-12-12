'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

interface VisitView {
  code: string;
  date: string;
  time: string;
  status: string;
  dogs: string;
  totalCents: number;
  amountPaidCents: number;
  amountAuthorizedCents: number;
  refundedCents: number;
  creditAppliedCents: number;
  paymentStatus: string;
  managePath: string;
}

interface ClientView {
  client: { id: number; fullName: string; email: string; phone: string };
  dogs: Array<{
    id: number;
    name: string;
    breed: string;
    size: string;
    coatType: string;
    vaccinated: boolean;
    notes: string;
  }>;
  visits: VisitView[];
  totals: { paidCents: number; owedCents: number; refundedCents: number };
  studio: { name: string; phone: string; email: string; currency: string; allowRebook: boolean };
}

function money(cents: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

/** One plain sentence about the money on a visit. */
function moneyLine(visit: VisitView, currency: string): string {
  if (visit.status === 'cancelled') {
    return visit.amountPaidCents > 0
      ? `Cancelled. Paid ${money(visit.amountPaidCents, currency)}.`
      : 'Cancelled.';
  }
  const parts: string[] = [];
  if (visit.amountPaidCents > 0) parts.push(`Paid ${money(visit.amountPaidCents, currency)}`);
  if (visit.amountAuthorizedCents > 0) {
    parts.push(`Card holds ${money(visit.amountAuthorizedCents, currency)}`);
  }
  if (visit.creditAppliedCents > 0) {
    parts.push(`Credit used ${money(visit.creditAppliedCents, currency)}`);
  }
  if (visit.refundedCents > 0) parts.push(`Refunded ${money(visit.refundedCents, currency)}`);
  const owed = Math.max(
    0,
    visit.totalCents -
      visit.amountPaidCents -
      visit.amountAuthorizedCents -
      visit.creditAppliedCents,
  );
  parts.push(owed > 0 ? `Due ${money(owed, currency)}` : 'Nothing left to pay');
  return `${parts.join(' · ')}.`;
}

export default function ClientPortal({
  token,
  studioName,
}: {
  /** The key from the sign-in email, when the page opens from that link. */
  token: string;
  studioName: string;
}) {
  const [view, setView] = useState<ClientView | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');
  const started = useRef(false);

  const signInWithLink = useCallback(async (linkToken: string) => {
    try {
      const res = await fetch('/api/public/client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sign_in', token: linkToken }),
      });
      const data = (await res.json()) as ClientView & { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'That link did not work. Please ask for a new one.');
        return;
      }
      setView(data);
      setError('');
    } catch {
      setError('Could not reach the studio. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadExisting = useCallback(async () => {
    try {
      const res = await fetch('/api/public/client', { cache: 'no-store' });
      if (res.status === 401) {
        setView(null);
        return;
      }
      const data = (await res.json()) as ClientView & { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load your visits.');
        return;
      }
      setView(data);
    } catch {
      setError('Could not reach the studio. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    if (token) {
      await signInWithLink(token);
      return;
    }
    await loadExisting();
  }, [loadExisting, signInWithLink, token]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load]);

  async function requestLink(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await fetch('/api/public/client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request_link', email }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not send the link. Please try again.');
        return;
      }
      setSent(data.message ?? 'Check your inbox for the sign-in link.');
    } catch {
      setError('Could not reach the studio. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await fetch('/api/public/client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sign_out' }),
      });
      setView(null);
      setSent('');
      setEmail('');
      setNotice('You are signed out.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading your visits…</p>;
  }

  if (error && !view) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h1 className="text-xl font-semibold">We cannot open your page</h1>
        <p className="mt-2 text-sm">{error}</p>
        <a href="/client" className="mt-4 inline-block text-sm font-semibold underline">
          Ask for a new sign-in link
        </a>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {studioName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Your visits</h1>
          <p className="mt-1 text-sm text-slate-600">
            Type the email address you booked with. We send a link that signs you in. No password
            to remember.
          </p>
        </div>

        {sent ? (
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-800">
            <p>{sent}</p>
            <p className="mt-2 text-slate-500">The link works one time.</p>
          </div>
        ) : (
          <form
            className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
            onSubmit={requestLink}
          >
            <label className="block text-xs font-semibold text-slate-600">
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        )}

        <p className="text-xs text-slate-500">
          No booking yet?{' '}
          <a href="/booking" className="font-semibold underline">
            Book a visit
          </a>
        </p>
      </div>
    );
  }

  const currency = view.studio.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {view.studio.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Hello, {view.client.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {view.visits.length === 0
              ? 'No visits yet.'
              : `${view.visits.length} visit${view.visits.length === 1 ? '' : 's'} on this account.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          disabled={busy}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"
        >
          Sign out
        </button>
      </div>

      {notice ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-800">
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Paid</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">
            {money(view.totals.paidCents, currency)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Due</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">
            {money(view.totals.owedCents, currency)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Refunded</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">
            {money(view.totals.refundedCents, currency)}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Visits</h2>
        {view.visits.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nothing booked yet.{' '}
            {view.studio.allowRebook ? (
              <a href="/booking" className="font-semibold underline">
                Book a visit
              </a>
            ) : null}
          </p>
        ) : (
          <ul className="space-y-2">
            {view.visits.map((visit) => (
              <li
                key={visit.code}
                className="rounded-lg border border-slate-200 bg-white p-4 text-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {visit.date} at {visit.time}
                  </p>
                  <p className="text-xs uppercase tracking-wide text-slate-500">{visit.status}</p>
                </div>
                <p className="mt-1 text-slate-700">
                  {visit.dogs} · {visit.code}
                </p>
                <p className="mt-1 text-slate-600">{moneyLine(visit, currency)}</p>
                {visit.managePath ? (
                  <a
                    href={visit.managePath}
                    className="mt-2 inline-block text-xs font-semibold text-slate-800 underline"
                  >
                    Open this visit
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Your dogs</h2>
        {view.dogs.length === 0 ? (
          <p className="text-sm text-slate-600">No dogs on this account yet.</p>
        ) : (
          <ul className="space-y-2">
            {view.dogs.map((dog) => (
              <li key={dog.id} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                <p className="font-semibold text-slate-900">{dog.name}</p>
                <p className="mt-1 text-slate-600">
                  {dog.breed} · {dog.size} · {dog.coatType}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {dog.vaccinated ? 'Vaccinations on file' : 'Please send your vaccination record'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4 text-sm">
        {view.studio.allowRebook ? (
          <a
            href="/booking"
            className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
          >
            Book again
          </a>
        ) : null}
        {view.studio.phone ? (
          <a href={`tel:${view.studio.phone}`} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-800">
            Call {view.studio.phone}
          </a>
        ) : null}
      </div>

      <p className="text-xs text-slate-500">
        Need a change? Open a visit above. Online changes close before the visit starts.
      </p>
    </div>
  );
}
