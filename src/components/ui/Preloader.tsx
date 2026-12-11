'use client';

import React from 'react';
import { PawPrint } from 'lucide-react';

export function Spinner({
  size = 22,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block rounded-full border-2 border-slate-200 border-t-slate-900 fg-spin ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Indeterminate progress bar. Use it for saves and long fetches.
 */
export function ProgressBar({
  label,
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          {label}
        </p>
      )}
      <div
        role="progressbar"
        aria-valuetext={label ?? 'Loading'}
        className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-slate-900 fg-progress-bar" />
      </div>
    </div>
  );
}

/**
 * Full-screen console preloader: brand mark, animated ring and progress bar.
 */
export default function Preloader({
  label = 'Loading studio console',
  sublabel = 'Reading bookings, clients, services and pages.',
  title = 'FireGroom Studio',
}: {
  label?: string;
  sublabel?: string;
  title?: string;
}) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(ellipse at center, black 20%, transparent 72%)',
          WebkitMaskImage:
            'radial-gradient(ellipse at center, black 20%, transparent 72%)',
        }}
      />

      <div className="relative w-full max-w-sm fg-rise">
        <div className="bg-white border border-slate-200 rounded-2xl p-7 shadow-[0_20px_60px_-40px_rgba(15,23,42,0.5)] space-y-6">
          <div className="flex items-center gap-3">
            <span className="relative inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-900 text-white">
              <PawPrint className="w-5 h-5" />
              <span className="absolute inset-0 rounded-xl ring-2 ring-slate-900/20 fg-pulse" />
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-900">
                {title}
              </p>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">
                Admin console
              </p>
            </div>
          </div>

          <ProgressBar label={label} />

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">{sublabel}</p>
            <Spinner />
          </div>
        </div>
      </div>
    </div>
  );
}
