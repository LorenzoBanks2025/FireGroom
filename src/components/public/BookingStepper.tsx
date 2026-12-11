'use client';

import React from 'react';
import { Check } from 'lucide-react';
import type { ThemeSpec } from '../../lib/themes.ts';

export interface BookingStep {
  id: string;
  label: string;
  hint: string;
}

export default function BookingStepper({
  steps,
  current,
  onSelect,
  theme,
}: {
  steps: readonly BookingStep[];
  current: number;
  onSelect: (index: number) => void;
  theme: ThemeSpec;
}) {
  const progress = Math.round(((current + 1) / steps.length) * 100);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p
          className="text-xs font-semibold uppercase tracking-[0.14em]"
          style={{ color: theme.palette.muted }}
        >
          Step {current + 1} of {steps.length}
        </p>
        <p className="text-xs tabular-nums" style={{ color: theme.palette.muted }}>
          {progress}% complete
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        aria-label="Booking progress"
        className="h-1.5 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: theme.palette.surfaceAlt }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{ width: `${progress}%`, backgroundColor: theme.palette.accent }}
        />
      </div>

      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {steps.map((step, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                disabled={index > current}
                aria-current={active ? 'step' : undefined}
                className={`w-full flex items-start gap-2.5 p-2.5 text-left border transition-colors disabled:cursor-not-allowed ${theme.geometry.buttonClass}`}
                style={{
                  backgroundColor: active
                    ? theme.palette.surfaceAlt
                    : 'transparent',
                  borderColor: active ? theme.palette.accent : theme.palette.border,
                  opacity: index > current ? 0.55 : 1,
                }}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      done || active ? theme.palette.accent : theme.palette.surface,
                    color:
                      done || active ? theme.palette.accentInk : theme.palette.muted,
                    border: `1px solid ${
                      done || active ? theme.palette.accent : theme.palette.border
                    }`,
                  }}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span
                    className="block text-xs font-semibold"
                    style={{ color: theme.palette.ink }}
                  >
                    {step.label}
                  </span>
                  <span
                    className="block text-[11px] leading-snug"
                    style={{ color: theme.palette.muted }}
                  >
                    {step.hint}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
