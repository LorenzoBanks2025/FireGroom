'use client';

import React, { useMemo, useState } from 'react';
import { Bell, Calendar, Check, Clock, Save } from 'lucide-react';
import { formatCurrencyCents, formatTimeDisplay } from '../../lib/booking-logic.ts';
import type { BookingRecord, BookingStatus } from '../../lib/types.ts';

interface BookingsCalendarTabProps {
  bookings: BookingRecord[];
  currency: string;
  bearerToken: string;
  onBookingUpdated: (updated: BookingRecord) => void;
}

const STATUS_OPTIONS: Array<{ value: BookingStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_grooming', label: 'In Grooming' },
  { value: 'completed', label: 'Completed' },
  { value: 'rescheduled', label: 'Rescheduled' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function BookingsCalendarTab({
  bookings,
  currency,
  bearerToken,
  onBookingUpdated,
}: BookingsCalendarTabProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [viewMode, setViewMode] = useState<'today' | 'all' | 'calendar'>('today');
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [notesDrafts, setNotesDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string>('');

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (viewMode === 'today' && b.appointmentDate !== todayStr) return false;
      if (viewMode === 'calendar' && b.appointmentDate !== selectedDate) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      return true;
    });
  }, [bookings, viewMode, todayStr, selectedDate, statusFilter]);

  const calendarDays = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      if (b.status !== 'cancelled') {
        counts.set(b.appointmentDate, (counts.get(b.appointmentDate) ?? 0) + 1);
      }
    }
    const days: Array<{ date: string; dayNum: string; label: string; count: number }> = [];
    const base = new Date();
    for (let i = -3; i <= 10; i++) {
      const d = new Date(base);
      d.setUTCDate(base.getUTCDate() + i);
      const iso = d.toISOString().slice(0, 10);
      days.push({
        date: iso,
        dayNum: iso.slice(8, 10),
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        count: counts.get(iso) ?? 0,
      });
    }
    return days;
  }, [bookings]);

  async function patchBooking(id: number, payload: Record<string, unknown>, message: string) {
    setBusyId(id);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/bookings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();
      if (res.ok && data.booking) {
        onBookingUpdated(data.booking);
        setFeedback(message);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div role="tablist" aria-label="Schedule Views" className="inline-flex p-1 bg-slate-100 rounded-md gap-1">
          {[
            { id: 'today', label: 'Today’s Schedule' },
            { id: 'calendar', label: 'Calendar Strip' },
            { id: 'all', label: 'All Bookings' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setViewMode(t.id as 'today' | 'calendar' | 'all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors ${
                viewMode === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="booking-status-filter" className="text-xs font-medium text-slate-600">
            Status:
          </label>
          <select
            id="booking-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Calendar Strip */}
      {viewMode === 'calendar' && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Calendar className="w-4 h-4" />
              <span>Select Day</span>
            </div>
            <input
              type="date"
              aria-label="Jump to calendar date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
            {calendarDays.map((d) => {
              const active = d.date === selectedDate;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  className={`p-2 rounded-md border text-center transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="block text-[10px] opacity-75">{d.label}</span>
                  <span className="block text-sm font-bold tabular-nums">{d.dayNum}</span>
                  <span className="block text-[10px] tabular-nums">
                    {d.count > 0 ? `${d.count} appt` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Appointments List */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">No appointments match this view</p>
          <p className="text-xs text-slate-500">
            Switch to All Bookings or pick another date on the calendar strip.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => {
            const noteVal = notesDrafts[b.id] ?? b.groomerNotes;
            return (
              <div
                key={b.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {b.bookingCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {b.appointmentDate} at {formatTimeDisplay(b.appointmentTime)} (
                        {b.totalDurationMinutes}m)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{b.paymentGateway.replace('_', '.')}</span>
                      {b.recurrence !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Recurring ({b.recurrence.replace(/_/g, ' ')})</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {b.clientName} — {b.items.map((i) => `${i.dogName} (${i.breed})`).join(', ')}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {b.clientPhone} · {b.clientEmail} · Services:{' '}
                      {b.items.map((i) => i.serviceName).join(', ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="text-base font-bold tabular-nums text-slate-900">
                      {formatCurrencyCents(b.totalCents, currency)}
                    </span>

                    <select
                      aria-label={`Status for ${b.bookingCode}`}
                      value={b.status}
                      disabled={busyId === b.id}
                      onChange={(e) =>
                        patchBooking(
                          b.id,
                          { status: e.target.value },
                          `Updated ${b.bookingCode} status to ${e.target.value}.`,
                        )
                      }
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white text-slate-900"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() =>
                        patchBooking(
                          b.id,
                          { sendReminder: true },
                          `SMS reminder dispatched for ${b.bookingCode}.`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {b.reminderSent ? 'Resend SMS Reminder' : 'Send SMS Reminder'}
                    </button>
                  </div>
                </div>

                {/* Groomer Notes Editor */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-slate-100">
                  <input
                    type="text"
                    aria-label={`Groomer notes for ${b.bookingCode}`}
                    placeholder="Add groomer coat notes, blade lengths, or pickup remarks..."
                    value={noteVal}
                    onChange={(e) =>
                      setNotesDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() =>
                      patchBooking(
                        b.id,
                        { groomerNotes: noteVal },
                        `Saved groomer notes for ${b.bookingCode}.`,
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Note
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
