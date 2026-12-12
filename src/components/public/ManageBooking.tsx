'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface ManageView {
  code: string;
  date: string;
  time: string;
  status: string;
  dogs: string;
  totalCents: number;
  amountPaidCents: number;
  /** Money held on the card, charged at pickup. */
  amountAuthorizedCents?: number;
  /** Credit the studio spent on this visit. */
  creditAppliedCents?: number;
  paymentStatus: string;
  hoursUntilStart: number;
  windowHours: number;
  canCancel: boolean;
  canReschedule: boolean;
  policy: string;
  studioName: string;
  studioPhone: string;
}

function money(cents: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

export default function ManageBooking({
  token,
  studioName,
}: {
  token: string;
  studioName: string;
}) {
  const [view, setView] = useState<ManageView | null>(null);
  const [error, setError] = useState(
    token ? '' : 'This link has no key. Please use the link in your email.',
  );
  const loaded = useRef(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [showMove, setShowMove] = useState(false);
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [photoCount, setPhotoCount] = useState(0);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/public/booking/manage?token=${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as { booking?: ManageView; error?: string };
      if (!res.ok || !data.booking) {
        setError(data.error ?? 'This link is not valid.');
        return;
      }
      setView(data.booking);
      setError('');
    } catch {
      setError('Could not load this visit. Please check your connection.');
    }
  }, [token]);

  useEffect(() => {
    if (!token || loaded.current) return;
    loaded.current = true;
    void load();
  }, [load, token]);

  // The photo link shows only when the studio shared at least one photo.
  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/public/gallery?t=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as { photos?: unknown[] };
        if (active && Array.isArray(data.photos)) setPhotoCount(data.photos.length);
      })
      .catch(() => {
        // A failed check only hides the link. The visit page still works.
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setNotice('');
    try {
      const res = await fetch('/api/public/booking/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, ...body }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; moneyNote?: string };
      if (!res.ok || !data.ok) {
        setNotice(data.error ?? 'That change did not go through.');
        return;
      }
      setNotice(
        body.action === 'cancel'
          ? `Your visit is cancelled. ${data.moneyNote ?? ''}`.trim()
          : 'Your visit moved. A confirmation email is on its way.',
      );
      setShowCancel(false);
      setShowMove(false);
      await load();
    } catch {
      setNotice('Could not reach the studio. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h1 className="text-xl font-semibold">We cannot open this link</h1>
        <p className="mt-2 text-sm">{error}</p>
      </div>
    );
  }

  if (!view) {
    return <p className="text-sm text-slate-500">Loading your visit…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {studioName}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Booking {view.code}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {view.dogs} · {view.date} at {view.time}
        </p>
        {view.paymentStatus === 'authorized' ? (
          <p className="mt-1 text-sm text-slate-600">
            {view.amountAuthorizedCents && view.amountAuthorizedCents > 0
              ? `Your card holds ${money(view.amountAuthorizedCents)} for this visit. It is charged at pickup.`
              : 'Money is held for this visit and charged at pickup.'}
          </p>
        ) : view.paymentStatus !== 'pending' ? (
          <p className="mt-1 text-sm text-slate-600">
            Paid: {money(view.amountPaidCents)} of {money(view.totalCents)}
          </p>
        ) : null}
        {view.creditAppliedCents && view.creditAppliedCents > 0 ? (
          <p className="mt-1 text-sm text-slate-600">
            Credit used on this visit: {money(view.creditAppliedCents)}
          </p>
        ) : null}
      </div>

      {notice ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-800">
          {notice}
        </div>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <p>{view.policy}</p>
        <p className="mt-2 text-slate-500">
          Changes close {view.windowHours} hours before the visit.
          {view.studioPhone ? ` Call ${view.studioPhone} for help.` : ''}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {view.canReschedule ? (
          <button
            type="button"
            onClick={() => {
              setShowMove((v) => !v);
              setShowCancel(false);
            }}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Move this visit
          </button>
        ) : null}
        {view.canCancel ? (
          <button
            type="button"
            onClick={() => {
              setShowCancel((v) => !v);
              setShowMove(false);
            }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800"
          >
            Cancel this visit
          </button>
        ) : null}
      </div>

      {showMove ? (
        <form
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ action: 'reschedule', date, time });
          }}
        >
          <p className="text-sm font-semibold text-slate-900">Pick a new date and time</p>
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-semibold text-slate-600">
              Date
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 block rounded border border-slate-300 px-2 py-1 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Time
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 block rounded border border-slate-300 px-2 py-1 text-sm"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Move my visit'}
          </button>
        </form>
      ) : null}

      {showCancel ? (
        <form
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ action: 'cancel', reason });
          }}
        >
          <p className="text-sm font-semibold text-slate-900">Cancel this visit?</p>
          <label className="block text-xs font-semibold text-slate-600">
            Why? (optional)
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Cancelling…' : 'Yes, cancel this visit'}
          </button>
        </form>
      ) : null}

      {photoCount > 0 ? (
        <p className="text-xs text-slate-500">
          <a
            href={`/gallery?t=${encodeURIComponent(token)}`}
            className="font-semibold text-slate-700 underline"
          >
            See your dog photos
          </a>
          .
        </p>
      ) : null}

      <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
        See every visit, receipt and dog on{' '}
        <a href="/client" className="font-semibold text-slate-700 underline">
          your client page
        </a>
        .
      </p>
    </div>
  );
}
