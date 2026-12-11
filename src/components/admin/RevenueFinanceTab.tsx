'use client';

import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download } from 'lucide-react';
import { formatCurrencyCents } from '../../lib/booking-logic.ts';
import type { BookingRecord, SiteSettingsData } from '../../lib/types.ts';

interface RevenueFinanceTabProps {
  bookings: BookingRecord[];
  settings: SiteSettingsData;
}

export default function RevenueFinanceTab({
  bookings,
  settings,
}: RevenueFinanceTabProps) {
  const [reportType, setReportType] = useState<'summary' | 'gateway' | 'services'>(
    'summary',
  );
  const [statusScope, setStatusScope] = useState<'active' | 'completed'>('active');

  const includedBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusScope === 'completed') return b.status === 'completed';
      return b.status !== 'cancelled';
    });
  }, [bookings, statusScope]);

  const metrics = useMemo(() => {
    const totalCents = includedBookings.reduce((sum, b) => sum + b.totalCents, 0);
    const count = includedBookings.length;
    const avgCents = count > 0 ? Math.round(totalCents / count) : 0;
    const recurringCount = includedBookings.filter((b) => b.recurrence !== 'none').length;
    const multiDogCount = includedBookings.filter((b) => b.items.length >= 2).length;

    const byGateway = new Map<string, { count: number; cents: number }>();
    const byDate = new Map<string, number>();
    const byService = new Map<string, { count: number; cents: number }>();

    for (const b of includedBookings) {
      const gw = byGateway.get(b.paymentGateway) ?? { count: 0, cents: 0 };
      gw.count += 1;
      gw.cents += b.totalCents;
      byGateway.set(b.paymentGateway, gw);

      byDate.set(b.appointmentDate, (byDate.get(b.appointmentDate) ?? 0) + b.totalCents);

      for (const item of b.items) {
        const svc = byService.get(item.serviceName) ?? { count: 0, cents: 0 };
        svc.count += 1;
        svc.cents += item.subtotalCents;
        byService.set(item.serviceName, svc);
      }
    }

    const dailySeries = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8);

    return {
      totalCents,
      count,
      avgCents,
      recurringCount,
      multiDogCount,
      gatewayBreakdown: Array.from(byGateway.entries()),
      serviceBreakdown: Array.from(byService.entries()),
      dailySeries,
    };
  }, [includedBookings]);

  const maxDaily = Math.max(100, ...metrics.dailySeries.map(([, v]) => v));

  function exportPdfReport() {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`${settings.businessName} — Financial Report`, 14, 20);
    doc.setFontSize(10);
    doc.text(
      `Report Type: ${reportType.toUpperCase()} | Generated: ${new Date().toISOString().slice(0, 10)}`,
      14,
      28,
    );
    doc.text(
      `Total Revenue: ${formatCurrencyCents(metrics.totalCents, settings.currency)} | Bookings: ${metrics.count} | Avg Ticket: ${formatCurrencyCents(metrics.avgCents, settings.currency)}`,
      14,
      36,
    );

    let y = 48;
    doc.setFontSize(12);
    if (reportType === 'gateway') {
      doc.text('Revenue by Payment Gateway', 14, y);
      y += 8;
      doc.setFontSize(10);
      for (const [gw, stat] of metrics.gatewayBreakdown) {
        doc.text(
          `- ${gw.toUpperCase()}: ${stat.count} bookings — ${formatCurrencyCents(stat.cents, settings.currency)}`,
          16,
          y,
        );
        y += 7;
      }
    } else if (reportType === 'services') {
      doc.text('Revenue by Grooming Package', 14, y);
      y += 8;
      doc.setFontSize(10);
      for (const [name, stat] of metrics.serviceBreakdown) {
        doc.text(
          `- ${name}: ${stat.count} dogs — ${formatCurrencyCents(stat.cents, settings.currency)}`,
          16,
          y,
        );
        y += 7;
      }
    } else {
      doc.text('Booking Transaction Ledger', 14, y);
      y += 8;
      doc.setFontSize(9);
      for (const b of includedBookings.slice(0, 28)) {
        const line = `${b.appointmentDate} | ${b.bookingCode} | ${b.clientName} | ${b.paymentGateway} | ${formatCurrencyCents(b.totalCents, settings.currency)}`;
        doc.text(line, 14, y);
        y += 6;
        if (y > 275) {
          doc.addPage();
          y = 20;
        }
      }
    }

    doc.save(`firegroom-report-${reportType}-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  return (
    <div className="space-y-6">
      {/* Export & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Revenue scope"
            value={statusScope}
            onChange={(e) => setStatusScope(e.target.value as 'active' | 'completed')}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
          >
            <option value="active">All Non-Cancelled Bookings</option>
            <option value="completed">Completed Visits Only</option>
          </select>

          <select
            aria-label="PDF Report Type"
            value={reportType}
            onChange={(e) =>
              setReportType(e.target.value as 'summary' | 'gateway' | 'services')
            }
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
          >
            <option value="summary">Full Transaction Ledger PDF</option>
            <option value="gateway">Payment Gateway Breakdown PDF</option>
            <option value="services">Service Package Revenue PDF</option>
          </select>
        </div>

        <button
          type="button"
          onClick={exportPdfReport}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Export Report to PDF
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Total Studio Revenue</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrencyCents(metrics.totalCents, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{metrics.count} bookings</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Average Ticket Size</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrencyCents(metrics.avgCents, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Per appointment</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Recurring Plans</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {metrics.recurringCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Weekly / 4-week / Monthly</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Multi-Dog Bookings</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {metrics.multiDogCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">2+ dogs per visit</p>
        </div>
      </div>

      {/* Chart + Payment Gateway Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Revenue by Appointment Date
          </h3>
          {metrics.dailySeries.length === 0 ? (
            <p className="text-xs text-slate-500">No revenue entries yet.</p>
          ) : (
            <div className="space-y-3">
              {metrics.dailySeries.map(([date, cents]) => {
                const pct = Math.max(6, Math.round((cents / maxDaily) * 100));
                return (
                  <div key={date} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <span className="col-span-3 font-mono text-slate-600">{date}</span>
                    <div className="col-span-6 h-5 bg-slate-100 rounded overflow-hidden">
                      <div
                        className="h-full bg-slate-900 rounded"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="col-span-3 text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrencyCents(cents, settings.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Sales by Payment Gateway
          </h3>
          <div className="space-y-2.5 text-xs">
            {metrics.gatewayBreakdown.map(([gw, stat]) => (
              <div
                key={gw}
                className="flex items-center justify-between py-2 border-b border-slate-100"
              >
                <div>
                  <span className="font-semibold capitalize text-slate-900">
                    {gw.replace('_', '.')}
                  </span>
                  <span className="text-slate-500 ml-2">({stat.count} txns)</span>
                </div>
                <span className="font-bold tabular-nums text-slate-900">
                  {formatCurrencyCents(stat.cents, settings.currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Transaction Ledger</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Client</th>
                <th className="py-2 pr-4">Dogs</th>
                <th className="py-2 pr-4">Gateway</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {includedBookings.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-4 font-mono">{b.appointmentDate}</td>
                  <td className="py-2.5 pr-4 font-mono font-semibold">{b.bookingCode}</td>
                  <td className="py-2.5 pr-4">{b.clientName}</td>
                  <td className="py-2.5 pr-4">
                    {b.items.map((i) => i.dogName).join(', ')}
                  </td>
                  <td className="py-2.5 pr-4 capitalize">
                    {b.paymentGateway.replace('_', '.')}
                  </td>
                  <td className="py-2.5 pr-4 capitalize">{b.status.replace('_', ' ')}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">
                    {formatCurrencyCents(b.totalCents, settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
