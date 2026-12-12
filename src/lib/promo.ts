/**
 * Promo codes take money off a visit.
 *
 * The same rule runs on the booking page and on the server, so a code the
 * client sees as good is the code the server accepts. Money is always integer
 * cents, and a code can never make the total negative.
 */

export type PromoKind = 'percent' | 'amount';
export type PromoAudience = 'all' | 'new_clients';

export interface PromoRule {
  code: string;
  label: string;
  kind: PromoKind;
  /** Percent (1-100) for 'percent', or the amount in cents for 'amount'. */
  value: number;
  minTotalCents: number;
  startsAt: string | null;
  endsAt: string | null;
  maxUses: number;
  uses: number;
  audience: PromoAudience;
  active: boolean;
}

export interface PromoResult {
  ok: boolean;
  discountCents: number;
  /** One short sentence for the client when the code is refused. */
  reason: string;
}

/** Upper case, no spaces, letters, digits and a dash only. */
export function normalizePromoCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

function money(cents: number): string {
  return `$${(Math.max(0, cents) / 100).toFixed(2)}`;
}

function asDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/**
 * Works out the discount for one code against one visit total.
 * Returns the reason a code is refused, so the client is never left guessing.
 */
export function discountFor(params: {
  promo: PromoRule | null | undefined;
  totalCents: number;
  /** True when this client has no finished visit with the studio yet. */
  isNewClient?: boolean;
  now?: Date;
}): PromoResult {
  const total = Math.max(0, Math.round(Number(params.totalCents) || 0));
  const promo = params.promo;

  if (!promo) {
    return { ok: false, discountCents: 0, reason: 'That code is not valid.' };
  }
  if (!promo.active) {
    return { ok: false, discountCents: 0, reason: 'That code is not active.' };
  }
  if (total <= 0) {
    return { ok: false, discountCents: 0, reason: 'Add a visit before using a code.' };
  }

  const now = (params.now ?? new Date()).getTime();
  const starts = asDate(promo.startsAt);
  if (starts !== null && now < starts) {
    return { ok: false, discountCents: 0, reason: 'That code is not open yet.' };
  }
  const ends = asDate(promo.endsAt);
  if (ends !== null && now > ends) {
    return { ok: false, discountCents: 0, reason: 'That code has ended.' };
  }
  if (promo.maxUses > 0 && promo.uses >= promo.maxUses) {
    return {
      ok: false,
      discountCents: 0,
      reason: 'That code has been used the maximum number of times.',
    };
  }
  if (promo.audience === 'new_clients' && params.isNewClient === false) {
    return { ok: false, discountCents: 0, reason: 'That code is for new clients only.' };
  }
  if (promo.minTotalCents > 0 && total < promo.minTotalCents) {
    return {
      ok: false,
      discountCents: 0,
      reason: `That code needs a visit total of ${money(promo.minTotalCents)} or more.`,
    };
  }

  let discountCents = 0;
  if (promo.kind === 'percent') {
    const percent = Math.min(100, Math.max(0, Math.round(promo.value)));
    // Rounded down, so the studio never loses a cent it did not plan to give.
    discountCents = Math.floor((total * percent) / 100);
  } else {
    discountCents = Math.max(0, Math.round(promo.value));
  }

  if (discountCents <= 0) {
    return { ok: false, discountCents: 0, reason: 'That code takes nothing off this visit.' };
  }

  discountCents = Math.min(discountCents, total);
  return {
    ok: true,
    discountCents,
    reason: `${promo.label || promo.code} takes ${money(discountCents)} off.`,
  };
}

/** True when the studio still has uses left, so the admin can see it at a glance. */
export function usesLeft(promo: Pick<PromoRule, 'maxUses' | 'uses'>): number {
  if (promo.maxUses <= 0) return -1;
  return Math.max(0, promo.maxUses - promo.uses);
}
