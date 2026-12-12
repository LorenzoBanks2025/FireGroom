'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';

/** Joins the waiting list when the calendar has no slot the client wants. */
export default function WaitlistForm({ studioName }: { studioName: string }) {
  const [clientName, setClientName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // The booking page passes the chosen groom and day so the client types less.
  const [prefill] = useState(() => {
    if (typeof window === 'undefined') return { service: '', date: '' };
    const params = new URLSearchParams(window.location.search);
    const date = params.get('date') ?? '';
    return {
      service: (params.get('service') ?? '').slice(0, 120),
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    };
  });
  const [serviceName, setServiceName] = useState(prefill.service);
  const [preferredDate, setPreferredDate] = useState(prefill.date);
  const [preferredTime, setPreferredTime] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'' | 'sent' | 'skipped' | 'failed' | 'none'>('');

  async function join() {
    if (!clientName.trim()) {
      setError('Please give your name.');
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setError('Please give an email address or a phone number.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/public/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          email,
          phone,
          serviceName,
          preferredDate,
          preferredTime,
          notes,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        confirmation?: 'sent' | 'skipped' | 'failed' | 'none';
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'The waiting list did not save. Please try again.');
        return;
      }
      setConfirmation(data.confirmation ?? 'none');
    } catch {
      setError('Could not reach the studio. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (confirmation) {
    return (
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-6 text-teal-900">
        <h1 className="text-xl font-semibold">You are on the list</h1>
        <p className="mt-2 text-sm">
          {confirmation === 'sent'
            ? `We sent a confirmation to ${email}. We will contact you when a slot frees up.`
            : `We saved your request. ${studioName} will contact you when a slot frees up.`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {studioName}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Join the waiting list</h1>
        <p className="mt-1 text-sm text-slate-500">
          No slot that suits you? Tell us what you need. We call you when one frees up.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="wl-name" className="block text-xs font-semibold text-slate-700 mb-1">
            Your name
          </label>
          <input
            id="wl-name"
            type="text"
            maxLength={120}
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="wl-email" className="block text-xs font-semibold text-slate-700 mb-1">
            Email
          </label>
          <input
            id="wl-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="wl-phone" className="block text-xs font-semibold text-slate-700 mb-1">
            Phone
          </label>
          <input
            id="wl-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="wl-service" className="block text-xs font-semibold text-slate-700 mb-1">
            Groom
          </label>
          <input
            id="wl-service"
            type="text"
            maxLength={120}
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="wl-date" className="block text-xs font-semibold text-slate-700 mb-1">
            Best date
          </label>
          <input
            id="wl-date"
            type="date"
            value={preferredDate}
            onChange={(e) => setPreferredDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="wl-time" className="block text-xs font-semibold text-slate-700 mb-1">
            Best time
          </label>
          <input
            id="wl-time"
            type="time"
            value={preferredTime}
            onChange={(e) => setPreferredTime(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
      </div>

      <div>
        <label htmlFor="wl-notes" className="block text-xs font-semibold text-slate-700 mb-1">
          Anything else
        </label>
        <textarea
          id="wl-notes"
          rows={2}
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => void join()}
        disabled={busy}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Join the list
      </button>
    </div>
  );
}
