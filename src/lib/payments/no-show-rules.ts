import type { NoShowConfig } from '../types.ts';
import { hoursUntilAppointment } from '../booking-logic.ts';

/**
 * The no-show rules, with no database or provider code. The admin panel and
 * the booking API both read this file, so the page and the server always agree.
 */

/** What the studio should do to take the fee. */
export type NoShowAction =
  | 'none' // No fee applies.
  | 'keep' // The fee is already paid, so the studio keeps it.
  | 'capture_hold' // Take the fee from the card hold.
  | 'collect'; // No card is on file. Collect the fee in person.

export interface NoShowDecision {
  action: NoShowAction;
  /** The fee the studio's rule sets, in cents. */
  feeCents: number;
  /** How much of that fee is covered by money already held or paid. */
  coveredCents: number;
  /** Money still to collect, in cents. */
  dueCents: number;
  /** One sentence for the admin, and for the client email when useful. */
  note: string;
}

export const DEFAULT_NO_SHOW_CONFIG: NoShowConfig = {
  enabled: false,
  feeMode: 'keep_deposit',
  feePercent: 50,
  lateCancelKeepsDeposit: true,
  policyNote: '',
};

function money(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)}`;
  }
}

function clampCents(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Fills in the parts a saved setting may not have yet. */
export function readNoShowConfig(raw: unknown): NoShowConfig {
  const saved = (raw ?? {}) as Partial<NoShowConfig>;
  const modes: NoShowConfig['feeMode'][] = ['keep_deposit', 'charge_percent', 'charge_hold'];
  return {
    enabled: saved.enabled === true,
    feeMode: modes.includes(saved.feeMode as NoShowConfig['feeMode'])
      ? (saved.feeMode as NoShowConfig['feeMode'])
      : DEFAULT_NO_SHOW_CONFIG.feeMode,
    feePercent: clampCents(Number(saved.feePercent ?? 50), 0, 100),
    lateCancelKeepsDeposit: saved.lateCancelKeepsDeposit !== false,
    policyNote: (saved.policyNote ?? '').slice(0, 400),
  };
}

/**
 * The fee for one missed visit.
 *
 * - keep_deposit keeps the deposit the client already paid.
 * - charge_percent takes a share of the visit total. Money already paid comes
 *   first, then the card hold, then the studio collects the rest.
 * - charge_hold takes the whole hold off the card.
 */
export function noShowFeeCents(params: {
  config: unknown;
  totalCents: number;
  amountPaidCents: number;
  amountAuthorizedCents: number;
  /** The deposit share the studio set, in cents. */
  depositCents?: number;
  currency?: string;
}): NoShowDecision {
  const config = readNoShowConfig(params.config);
  const currency = params.currency ?? 'USD';
  const total = clampCents(params.totalCents, 0, Number.MAX_SAFE_INTEGER);
  const paid = clampCents(params.amountPaidCents, 0, total);
  const hold = clampCents(params.amountAuthorizedCents, 0, total);

  if (!config.enabled) {
    return {
      action: 'none',
      feeCents: 0,
      coveredCents: 0,
      dueCents: 0,
      note: 'The studio does not charge a fee for a missed visit.',
    };
  }

  if (config.feeMode === 'keep_deposit') {
    const deposit =
      params.depositCents === undefined
        ? paid
        : clampCents(params.depositCents, 0, total);
    const fee = Math.min(paid, deposit);
    if (fee <= 0) {
      return {
        action: 'none',
        feeCents: 0,
        coveredCents: 0,
        dueCents: 0,
        note: 'No deposit was paid on this visit, so there is nothing to keep.',
      };
    }
    return {
      action: 'keep',
      feeCents: fee,
      coveredCents: fee,
      dueCents: 0,
      note: `The studio keeps the ${money(fee, currency)} deposit. No money moves now.`,
    };
  }

  if (config.feeMode === 'charge_hold') {
    if (hold <= 0) {
      if (paid > 0) {
        return {
          action: 'keep',
          feeCents: paid,
          coveredCents: paid,
          dueCents: 0,
          note: `There is no hold on the card. The studio keeps the ${money(paid, currency)} already paid.`,
        };
      }
      return {
        action: 'none',
        feeCents: 0,
        coveredCents: 0,
        dueCents: 0,
        note: 'There is no hold on the card and nothing was paid.',
      };
    }
    return {
      action: 'capture_hold',
      feeCents: hold,
      coveredCents: hold,
      dueCents: 0,
      note: `The studio charges the ${money(hold, currency)} held on the card.`,
    };
  }

  // charge_percent
  const percent = clampCents(config.feePercent, 0, 100);
  const fee = clampCents((total * percent) / 100, 0, total);
  if (fee <= 0) {
    return {
      action: 'none',
      feeCents: 0,
      coveredCents: 0,
      dueCents: 0,
      note: 'The fee is set to 0 percent, so nothing is charged.',
    };
  }

  if (paid >= fee) {
    return {
      action: 'keep',
      feeCents: fee,
      coveredCents: fee,
      dueCents: 0,
      note: `The studio keeps ${money(fee, currency)} of the money already paid.`,
    };
  }

  if (hold > 0) {
    const fromHold = Math.min(hold, fee - paid);
    const covered = paid + fromHold;
    return {
      action: 'capture_hold',
      feeCents: fee,
      coveredCents: covered,
      dueCents: fee - covered,
      note:
        fee - covered > 0
          ? `The studio takes ${money(covered, currency)} from the card hold and collects ${money(fee - covered, currency)} in person.`
          : `The studio takes ${money(covered, currency)} from the card hold.`,
    };
  }

  return {
    action: 'collect',
    feeCents: fee,
    coveredCents: paid,
    dueCents: fee - paid,
    note: `No card is held for this visit. The studio collects ${money(fee - paid, currency)} in person.`,
  };
}

/**
 * True when the client is inside the studio's change window, so the visit is a
 * late cancellation rather than a normal one.
 */
export function isLateCancel(params: {
  appointmentDate: string;
  appointmentTime: string;
  cancellationWindowHours: number;
  now: { date: string; minutes: number };
}): boolean {
  const hoursLeft = hoursUntilAppointment(
    params.appointmentDate,
    params.appointmentTime,
    params.now,
  );
  const windowHours = Math.max(0, Number(params.cancellationWindowHours) || 0);
  return hoursLeft >= 0 && hoursLeft < windowHours;
}
