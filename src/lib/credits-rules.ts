import type { CreditsConfig } from './types.ts';

/**
 * The pure rules for prepaid packs, gift cards and studio credit.
 *
 * This file has no database imports, so a browser component can use the same
 * rules the server uses.
 */

/** Letters and digits that cannot be confused with each other. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_CREDITS_CONFIG: CreditsConfig = {
  enabled: false,
  allowGiftCards: false,
  expiryMonths: 12,
};

/** Fills a saved config, so a missing key never breaks the page. */
export function normalizeCreditsConfig(raw: unknown): CreditsConfig {
  const value = (raw ?? {}) as Partial<CreditsConfig>;
  const months = Number(value.expiryMonths);
  return {
    enabled: Boolean(value.enabled),
    allowGiftCards: Boolean(value.allowGiftCards),
    expiryMonths:
      Number.isFinite(months) && months >= 0 && months <= 120
        ? Math.round(months)
        : DEFAULT_CREDITS_CONFIG.expiryMonths,
  };
}

/** Random bytes from Web Crypto, which also runs in the browser. */
function randomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * A code the client shows at the studio, for example FGGC-8HK2.
 * The random part is 4 letters or digits from CODE_ALPHABET.
 */
export function newCreditCode(random: (size: number) => Uint8Array = randomBytes): string {
  const bytes = random(4);
  let body = '';
  for (let i = 0; i < 4; i += 1) {
    body += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `FGGC-${body}`;
}

export interface SpendResult {
  /** Money taken from the credit for this visit. */
  appliedCents: number;
  /** Money left on the credit after the spend. */
  newBalanceCents: number;
}

/**
 * Takes as much of the credit as the visit needs, and never more than the
 * credit holds. Both inputs are integer cents.
 */
export function spendCredit(params: { balanceCents: number; amountCents: number }): SpendResult {
  const balance = Math.max(0, Math.round(params.balanceCents));
  const wanted = Math.max(0, Math.round(params.amountCents));
  const appliedCents = Math.min(balance, wanted);
  return { appliedCents, newBalanceCents: balance - appliedCents };
}

/** Puts money back on a credit, for example when a visit is cancelled. */
export function refundCredit(params: {
  balanceCents: number;
  amountCents: number;
  maxCents: number;
}): SpendResult {
  const balance = Math.max(0, Math.round(params.balanceCents));
  const wanted = Math.max(0, Math.round(params.amountCents));
  const ceiling = Math.max(0, Math.round(params.maxCents));
  const appliedCents = Math.max(0, Math.min(wanted, ceiling - balance));
  return { appliedCents, newBalanceCents: balance + appliedCents };
}

/** True when the credit can still be spent. */
export function creditIsUsable(
  credit: { balanceCents: number; expiresAt?: string | Date | null },
  now: Date = new Date(),
): boolean {
  if (Math.max(0, Math.round(credit.balanceCents)) <= 0) return false;
  if (!credit.expiresAt) return true;
  const end = credit.expiresAt instanceof Date ? credit.expiresAt : new Date(credit.expiresAt);
  if (Number.isNaN(end.getTime())) return true;
  return end.getTime() > now.getTime();
}

/** The day a new credit stops working. 0 months means it never expires. */
export function expiryDate(months: number, now: Date = new Date()): Date | null {
  const safe = Number.isFinite(months) ? Math.round(months) : 0;
  if (safe <= 0) return null;
  const end = new Date(now.getTime());
  end.setMonth(end.getMonth() + safe);
  return end;
}
