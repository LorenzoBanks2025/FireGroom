import type { TaxConfig } from './types.ts';

/**
 * Tax on a visit.
 *
 * The booking total is always what the client pays. When prices include tax,
 * the tax comes out of that total. When tax is added on top, the total grows
 * by the tax. All money stays in integer cents, and no cent is lost.
 */
export const DEFAULT_TAX_CONFIG: TaxConfig = {
  enabled: false,
  label: 'Sales tax',
  ratePercent: 0,
  pricesIncludeTax: true,
  taxNumber: '',
};

export interface TaxBreakdown {
  enabled: boolean;
  label: string;
  ratePercent: number;
  pricesIncludeTax: boolean;
  /** Money before tax. */
  netCents: number;
  /** The tax part. */
  taxCents: number;
  /** What the client pays: net plus tax. */
  totalCents: number;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Fills a missing or half-saved tax setting with safe values. */
export function normalizeTaxConfig(raw: unknown): TaxConfig {
  const value = (raw ?? {}) as Partial<TaxConfig>;
  const label = typeof value.label === 'string' ? value.label.trim() : '';
  const taxNumber = typeof value.taxNumber === 'string' ? value.taxNumber.trim() : '';
  return {
    enabled: Boolean(value.enabled),
    label: label || DEFAULT_TAX_CONFIG.label,
    ratePercent: clampPercent(Number(value.ratePercent ?? 0)),
    // A saved setting with no choice keeps tax inside the price.
    pricesIncludeTax: value.pricesIncludeTax !== false,
    taxNumber,
  };
}

/** Rounds a fraction up at the half, using whole numbers only. */
function divideHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

/** The rate in hundredths of a percent, so 7.25% becomes 725. */
function rateBasis(ratePercent: number): number {
  return Math.round(clampPercent(ratePercent) * 100);
}

/**
 * Works out tax for one visit total.
 *
 * - pricesIncludeTax: the total stays fixed and the tax is a part of it.
 * - tax added on top: the total rises by the tax.
 * A disabled setting or a zero rate leaves the money untouched.
 */
export function computeTax(params: {
  totalCents: number;
  config: unknown;
}): TaxBreakdown {
  const config = normalizeTaxConfig(params.config);
  const total = Math.max(0, Math.round(params.totalCents));
  const basis = config.enabled ? rateBasis(config.ratePercent) : 0;

  if (basis === 0) {
    return {
      enabled: config.enabled,
      label: config.label,
      ratePercent: config.ratePercent,
      pricesIncludeTax: config.pricesIncludeTax,
      netCents: total,
      taxCents: 0,
      totalCents: total,
    };
  }

  if (config.pricesIncludeTax) {
    // tax = total * rate / (100 + rate)
    const taxCents = divideHalfUp(total * basis, 10000 + basis);
    return {
      enabled: true,
      label: config.label,
      ratePercent: config.ratePercent,
      pricesIncludeTax: true,
      netCents: total - taxCents,
      taxCents,
      totalCents: total,
    };
  }

  // tax = total * rate / 100
  const taxCents = divideHalfUp(total * basis, 10000);
  return {
    enabled: true,
    label: config.label,
    ratePercent: config.ratePercent,
    pricesIncludeTax: false,
    netCents: total,
    taxCents,
    totalCents: total + taxCents,
  };
}

/**
 * The tax inside an amount that already includes it, for example a stored
 * booking total on an invoice.
 */
export function taxFromGross(grossCents: number, config: unknown): number {
  const normalized = normalizeTaxConfig(config);
  const basis = normalized.enabled ? rateBasis(normalized.ratePercent) : 0;
  if (basis === 0) return 0;
  const gross = Math.max(0, Math.round(grossCents));
  return divideHalfUp(gross * basis, 10000 + basis);
}

/** The rate as a short text: 8, 7.25, 0.5. */
export function formatTaxRate(ratePercent: number): string {
  const rate = clampPercent(ratePercent);
  return `${Number(rate.toFixed(2))}%`;
}

/** One line the studio or the client can read, for example "Sales tax (8%) $5.60". */
export function formatTaxLine(breakdown: TaxBreakdown, currency: string): string {
  if (!breakdown.enabled) return '';
  const money = formatMoney(breakdown.taxCents, currency);
  return `${breakdown.label} (${formatTaxRate(breakdown.ratePercent)}) ${money}`;
}

/** Money for a note, with the studio currency. */
export function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: (currency || 'USD').toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)}`;
  }
}
