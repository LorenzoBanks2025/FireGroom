'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  Clock,
  Copy,
  FileText,
  KeyRound,
  RotateCcw,
  Save,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { formatCurrencyCents, formatTimeDisplay } from '../../lib/booking-logic.ts';
import type { BookingRecord, BookingStatus } from '../../lib/types.ts';

interface BookingsCalendarTabProps {
  bookings: BookingRecord[];
  currency: string;
  bearerToken: string;
  onBookingUpdated: (updated: BookingRecord) => void;
}

const PAYMENT_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'pending', label: 'Unpaid' },
  { value: 'authorized', label: 'Authorized (hold)' },
  { value: 'deposit_paid', label: 'Deposit paid' },
  { value: 'paid', label: 'Paid in full' },
  { value: 'disputed', label: 'Disputed' },
  { value: 'partially_refunded', label: 'Part refunded' },
  { value: 'refunded', label: 'Refunded' },
];

/** Payment states that still hold money the studio can send back. */
const REFUNDABLE_STATUSES = new Set(['paid', 'deposit_paid', 'partially_refunded', 'disputed']);

/** Gateway names for the missing-key warning. */
const GATEWAY_LABELS: Record<string, string> = {
  stripe: 'Stripe',
  paypal: 'PayPal',
  venmo: 'Venmo',
  cashapp: 'Cash App',
  authorize_net: 'Authorize.net',
  ach: 'ACH (GoCardless)',
};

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
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'error'>('ok');
  const [refundOpenId, setRefundOpenId] = useState<number | null>(null);
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');
  const [refundDrafts, setRefundDrafts] = useState<Record<number, string>>({});
  const [gatewayKeys, setGatewayKeys] = useState<Record<string, boolean> | null>(null);

  // Which gateways have their keys saved. A gateway with no keys fails at
  // booking time, so the studio should know before a client tries it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/gateways/status', {
          headers: { Authorization: `Bearer ${bearerToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { gateways?: Record<string, boolean> };
        if (!cancelled && data.gateways) setGatewayKeys(data.gateways);
      } catch {
        // The warning is a hint only, so a failed call is harmless.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bearerToken]);

  const missingKeyGateways = gatewayKeys
    ? Object.entries(gatewayKeys)
        .filter(([, ok]) => !ok)
        .map(([id]) => GATEWAY_LABELS[id] ?? id)
    : [];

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
        setFeedbackTone('ok');
      }
    } finally {
      setBusyId(null);
    }
  }

  /** Sends money back through the gateway that took it. */
  async function refundBooking(booking: BookingRecord, amountCents: number) {
    setBusyId(booking.id);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/bookings/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ id: booking.id, amountCents }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.booking) {
        onBookingUpdated(data.booking);
        setRefundOpenId(null);
        setFeedbackTone('ok');
        const reference = data.refund?.reference ? ` Reference: ${data.refund.reference}.` : '';
        setFeedback(
          `Refunded ${formatCurrencyCents(
            Number(data.refund?.amountCents ?? amountCents),
            currency,
          )} for ${booking.bookingCode}.${reference}`,
        );
      } else {
        setFeedbackTone('error');
        setFeedback(data.error ?? 'The refund did not go through.');
      }
    } catch {
      setFeedbackTone('error');
      setFeedback('The refund request failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  /** Marks a missed visit, then keeps or takes the fee the policy allows. */
  async function markNoShow(booking: BookingRecord) {
    setBusyId(booking.id);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/bookings/no-show', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ bookingCode: booking.bookingCode, mode: 'charge' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.booking) {
        onBookingUpdated(data.booking);
        setFeedbackTone('ok');
        setFeedback(
          data.moneyNote ??
            `${booking.bookingCode} is marked as a no-show.`,
        );
      } else {
        setFeedbackTone('error');
        setFeedback(data.error ?? 'The no-show was not recorded.');
      }
    } catch {
      setFeedbackTone('error');
      setFeedback('The no-show request failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  /** Charges a card hold. The provider takes the money, then we mark it paid. */
  async function chargeHold(booking: BookingRecord) {
    setBusyId(booking.id);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/bookings/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ id: booking.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.booking) {
        onBookingUpdated(data.booking);
        setFeedbackTone('ok');
        const reference = data.capture?.reference
          ? ` Reference: ${data.capture.reference}.`
          : '';
        setFeedback(
          `Charged ${formatCurrencyCents(
            Number(data.capture?.amountCents ?? booking.amountAuthorizedCents ?? 0),
            currency,
          )} for ${booking.bookingCode}.${reference}`,
        );
      } else {
        setFeedbackTone('error');
        setFeedback(data.error ?? 'The charge did not go through.');
      }
    } catch {
      setFeedbackTone('error');
      setFeedback('The charge request failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  /** Makes a fresh checkout link for the money still owed. */
  async function makePaymentLink(booking: BookingRecord) {
    setBusyId(booking.id);
    setFeedback('');
    setPaymentLinkUrl('');
    try {
      const res = await fetch('/api/admin/bookings/payment-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ id: booking.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        setPaymentLinkUrl(data.url);
        setFeedbackTone('ok');
        setFeedback(
          `Payment link for ${formatCurrencyCents(
            Number(data.amountCents ?? 0),
            currency,
          )} ready. Send it to the client.`,
        );
        try {
          await navigator.clipboard.writeText(String(data.url));
        } catch {
          // The link is shown on screen, so a blocked clipboard is harmless.
        }
      } else {
        setFeedbackTone('error');
        setFeedback(data.error ?? 'The payment link could not be made.');
      }
    } catch {
      setFeedbackTone('error');
      setFeedback('The payment link request failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  /** Builds one invoice PDF for a booking, with the money already applied. */
  const downloadInvoice = (b: BookingRecord) => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const money = (cents: number) => formatCurrencyCents(cents, currency);
    let y = 56;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Booking invoice', 48, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    y += 26;
    doc.text(`Booking: ${b.bookingCode}`, 48, y);
    y += 16;
    doc.text(`Client: ${b.clientName}`, 48, y);
    y += 16;
    doc.text(`Visit: ${b.appointmentDate} at ${b.appointmentTime}`, 48, y);
    y += 16;
    doc.text(`Payment method: ${GATEWAY_LABELS[b.paymentGateway] ?? b.paymentGateway}`, 48, y);
    y += 16;
    doc.text(`Payment status: ${b.paymentStatus.replace(/_/g, ' ')}`, 48, y);
    y += 28;

    doc.setFont('helvetica', 'bold');
    doc.text('Items', 48, y);
    doc.setFont('helvetica', 'normal');
    y += 18;
    for (const item of b.items) {
      const line = `${item.dogName} - ${item.serviceName}${
        item.addonNames.length ? ` + ${item.addonNames.join(', ')}` : ''
      }`;
      doc.text(line.slice(0, 70), 48, y);
      doc.text(money(item.subtotalCents), 500, y, { align: 'right' });
      y += 16;
    }

    y += 10;
    const rows: Array<[string, string]> = [];
    // Tax is inside the visit total, so the invoice can show both parts.
    if ((b.taxCents ?? 0) > 0) {
      rows.push(['Subtotal', money(b.totalCents - b.taxCents)]);
      rows.push(['Tax', money(b.taxCents)]);
    }
    rows.push(
      ['Total', money(b.totalCents)],
      ['Paid', money(b.amountPaidCents ?? 0)],
      ['Refunded', money(b.refundedCents ?? 0)],
      [
        'Balance due',
        money(Math.max(0, b.totalCents - (b.amountPaidCents ?? 0) + (b.refundedCents ?? 0))),
      ],
    );
    for (const [label, value] of rows) {
      doc.text(label, 48, y);
      doc.text(value, 500, y, { align: 'right' });
      y += 16;
    }

    doc.setFontSize(9);
    doc.setTextColor(110);
    doc.text('Generated from the studio console.', 48, y + 16);
    doc.save(`invoice-${b.bookingCode}.pdf`);
  };

  const canRefund = (b: BookingRecord) =>
    REFUNDABLE_STATUSES.has(b.paymentStatus) &&
    b.paymentGateway !== 'pay_at_studio' &&
    (b.amountPaidCents ?? 0) - (b.refundedCents ?? 0) > 0;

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

      {missingKeyGateways.length > 0 && (
        <div className="flex items-start gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-4 py-2.5">
          <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            No keys saved for {missingKeyGateways.join(', ')}. A client cannot pay with
            these methods until the keys are saved under API Keys &amp; Secrets.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 text-xs font-medium rounded-md px-4 py-2.5 border ${
            feedbackTone === 'ok'
              ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
              : 'text-red-700 bg-red-50 border-red-200'
          }`}
        >
          {feedbackTone === 'ok' ? (
            <Check className="w-4 h-4" />
          ) : (
            <AlertTriangle className="w-4 h-4" />
          )}
          <span>{feedback}</span>
        </div>
      )}

      {paymentLinkUrl && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            aria-label="Payment link"
            value={paymentLinkUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-800"
          />
          <button
            type="button"
            onClick={() => setPaymentLinkUrl('')}
            className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            Close
          </button>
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
                      <span className="capitalize">
                        {b.paymentGateway.replace(/_/g, ' ')}
                      </span>
                      {b.paymentStatus === 'disputed' && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold uppercase tracking-wide">
                          <AlertTriangle className="w-3 h-3" />
                          Disputed
                        </span>
                      )}
                      {b.paymentStatus === 'authorized' && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold uppercase tracking-wide">
                          <KeyRound className="w-3 h-3" />
                          Hold {formatCurrencyCents(b.amountAuthorizedCents ?? 0, currency)}
                        </span>
                      )}
                      {b.paymentStatus === 'partially_refunded' && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wide">
                          Part refunded
                        </span>
                      )}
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

                    <select
                      aria-label={`Payment status for ${b.bookingCode}`}
                      value={b.paymentStatus}
                      disabled={busyId === b.id}
                      onChange={(e) =>
                        patchBooking(
                          b.id,
                          { paymentStatus: e.target.value },
                          `Payment for ${b.bookingCode} set to ${e.target.value.replace(/_/g, ' ')}.`,
                        )
                      }
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white text-slate-900"
                    >
                      {PAYMENT_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {(b.refundedCents ?? 0) > 0 && (
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        Refunded {formatCurrencyCents(b.refundedCents, currency)}
                      </span>
                    )}

                    {canRefund(b) &&
                      (refundOpenId === b.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            step="0.01"
                            aria-label={`Refund amount for ${b.bookingCode}`}
                            value={refundDrafts[b.id] ?? ''}
                            onChange={(e) =>
                              setRefundDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                            }
                            className="w-24 px-2 py-1.5 text-xs border border-slate-300 rounded-md tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() => {
                              const dollars = Number(refundDrafts[b.id] ?? 0);
                              const cents = Math.round((Number.isFinite(dollars) ? dollars : 0) * 100);
                              if (cents > 0) void refundBooking(b, cents);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-md hover:bg-red-700 whitespace-nowrap disabled:opacity-60"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {busyId === b.id ? 'Refunding…' : 'Refund'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRefundOpenId(null)}
                            className="px-2 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => {
                            const held =
                              (b.amountPaidCents ?? 0) - (b.refundedCents ?? 0);
                            setRefundDrafts((prev) => ({
                              ...prev,
                              [b.id]: (held / 100).toFixed(2),
                            }));
                            setRefundOpenId(b.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-red-200 text-red-700 rounded-md hover:bg-red-50 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refund
                        </button>
                      ))}

                    {b.paymentStatus === 'authorized' && (
                      <button
                        type="button"
                        onClick={() => chargeHold(b)}
                        disabled={busyId === b.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {busyId === b.id ? 'Charging…' : 'Charge now'}
                      </button>
                    )}

                    {b.paymentGateway !== 'pay_at_studio' &&
                      b.totalCents - (b.amountPaidCents ?? 0) > 0 &&
                      b.paymentStatus !== 'authorized' && (
                        <button
                          type="button"
                          onClick={() => makePaymentLink(b)}
                          disabled={busyId === b.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-60"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {busyId === b.id ? 'Making…' : 'Payment link'}
                        </button>
                      )}

                    {!b.noShow &&
                      b.status !== 'cancelled' &&
                      b.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => markNoShow(b)}
                          disabled={busyId === b.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-amber-200 text-amber-800 rounded-md hover:bg-amber-50 whitespace-nowrap shrink-0 disabled:opacity-60"
                          title="Mark the visit as missed and apply the studio no-show rule"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {busyId === b.id ? 'Saving…' : 'No-show'}
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => downloadInvoice(b)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Invoice PDF
                    </button>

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

                {b.status === 'cancelled' && (b.cancelReason || b.cancelledBy) && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-md px-3 py-2">
                    Cancelled
                    {b.cancelledBy === 'client'
                      ? ' by the client'
                      : b.cancelledBy === 'studio'
                        ? ' by the studio'
                        : ''}
                    {b.cancelReason ? `: ${b.cancelReason}` : '.'}
                  </p>
                )}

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
