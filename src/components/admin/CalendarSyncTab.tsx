'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarSync, Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { BusyCalendar, SiteSettingsData } from '../../lib/types.ts';

interface CalendarSyncTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

function formatWhen(iso: string | null): string {
  if (!iso) return 'Not read yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not read yet';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * The studio already keeps a calendar. This tab reads its private address and
 * hides the slots that clash, so a vet run never becomes a double booking.
 */
export default function CalendarSyncTab({ bearerToken }: CalendarSyncTabProps) {
  const [calendars, setCalendars] = useState<BusyCalendar[]>([]);
  const [label, setLabel] = useState('My calendar');
  const [address, setAddress] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | 'new' | null>(null);
  const [loading, setLoading] = useState(true);

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` };

  // Reads the list only. The caller puts it into state, so an effect never
  // sets state during its own pass.
  const fetchList = useCallback(async () => {
    const res = await fetch('/api/admin/busy-calendars', {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    if (!res.ok) throw new Error('load failed');
    const data = (await res.json()) as { calendars?: BusyCalendar[] };
    return data.calendars ?? [];
  }, [bearerToken]);

  const load = useCallback(async () => {
    setCalendars(await fetchList());
  }, [fetchList]);

  useEffect(() => {
    let active = true;
    fetchList()
      .then((list) => {
        if (active) setCalendars(list);
      })
      .catch(() => {
        if (active) setError('Could not load the calendars.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchList]);

  async function addCalendar(e: React.FormEvent) {
    e.preventDefault();
    setBusyId('new');
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/busy-calendars', {
        method: 'POST',
        headers,
        body: JSON.stringify({ label, url: address }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        calendar?: BusyCalendar;
        events?: number;
        error?: string;
      };
      if (!res.ok || !data.calendar) {
        setError(data.error ?? 'The calendar was not saved.');
        return;
      }
      setAddress('');
      setLabel('My calendar');
      await load();
      setNotice(
        data.error
          ? `Saved, but the read failed: ${data.error}`
          : `Saved. Read ${data.events ?? 0} events from the calendar.`,
      );
    } catch {
      setError('The calendar request failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function refresh(calendar: BusyCalendar) {
    setBusyId(calendar.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/busy-calendars', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'refresh', id: calendar.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        calendar?: BusyCalendar;
        error?: string;
      };
      if (!res.ok || !data.calendar) {
        setError(data.error ?? 'The calendar could not be read.');
        return;
      }
      await load();
      setNotice(
        data.calendar.lastError
          ? `Read failed: ${data.calendar.lastError}`
          : `Read ${data.calendar.eventCount} events.`,
      );
    } catch {
      setError('The refresh request failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(calendar: BusyCalendar) {
    setBusyId(calendar.id);
    setError('');
    try {
      const res = await fetch('/api/admin/busy-calendars', {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: calendar.id, label: calendar.label, active: !calendar.active }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'The calendar was not saved.');
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function remove(calendar: BusyCalendar) {
    setBusyId(calendar.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/busy-calendars?id=${calendar.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'The calendar was not removed.');
        return;
      }
      await load();
      setNotice('Calendar removed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-semibold text-slate-900">Your own calendar</h2>
        <p className="text-xs text-slate-500 mt-1">
          Add the private address of the calendar you already use. The booking page hides every
          slot that clashes with an event in it. A vet run or a family holiday then never becomes a
          double booking.
        </p>
      </div>

      {error && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Add a calendar</h3>

        <form onSubmit={addCalendar} className="space-y-3">
          <div>
            <label htmlFor="cal-label" className="block text-xs font-semibold text-slate-700 mb-1">
              Name
            </label>
            <input
              id="cal-label"
              type="text"
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full max-w-sm px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="cal-url" className="block text-xs font-semibold text-slate-700 mb-1">
              Private iCal address
            </label>
            <input
              id="cal-url"
              type="url"
              inputMode="url"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md font-mono"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Google Calendar: Other calendars, Settings, then Secret address in iCal format.
              Outlook: Share, then Publish a calendar, then the ICS link. The address is a secret.
              It stays on this server and is never shown again in full.
            </p>
          </div>

          <button
            type="submit"
            disabled={busyId === 'new'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {busyId === 'new' ? 'Reading...' : 'Add calendar'}
          </button>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <CalendarSync className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Connected calendars</h3>
        </div>

        {loading ? (
          <p className="px-5 py-6 text-xs text-slate-500">Loading...</p>
        ) : calendars.length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-500">
            No calendar yet. The booking page uses the studio hours and the time off you add by
            hand.
          </p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-5 py-2 font-semibold">Name</th>
                <th className="px-3 py-2 font-semibold">Events</th>
                <th className="px-3 py-2 font-semibold">Last read</th>
                <th className="px-3 py-2 font-semibold">State</th>
                <th className="px-3 py-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {calendars.map((calendar) => (
                <tr key={calendar.id} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">
                    <p className="font-semibold text-slate-800">{calendar.label}</p>
                    {calendar.lastError && (
                      <p className="text-[11px] text-amber-700">{calendar.lastError}</p>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{calendar.eventCount}</td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {formatWhen(calendar.lastFetchedAt)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        calendar.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {calendar.active ? 'In use' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => refresh(calendar)}
                        disabled={busyId === calendar.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 disabled:opacity-60"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        {busyId === calendar.id ? 'Reading...' : 'Refresh'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggle(calendar)}
                        disabled={busyId === calendar.id}
                        className="px-2.5 py-1.5 text-[11px] font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 disabled:opacity-60"
                      >
                        {calendar.active ? 'Pause' : 'Use'}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(calendar)}
                        disabled={busyId === calendar.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-red-200 text-red-700 rounded-md hover:bg-red-50 disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="text-[11px] text-slate-500">
        A calendar is read when you add it, when you press Refresh, and every 15 minutes by the
        reminder job. A failed read keeps the last good events, so the booking page never opens a
        slot by mistake.
      </p>
    </div>
  );
}
