import type { ChargePlan, PaymentTiming } from '../types.ts';

/**
 * The money rule for one booking.
 *
 * The studio picks the timing once, in the admin panel. The gateway decides
 * what is possible: a card method can hold money for pickup, a bank debit and
 * a Cash App payment link cannot, so those fall back to "pay at pickup".
 */
export function supportsAuthorize(gateway: string): boolean {
  return (
    gateway === 'stripe' ||
    gateway === 'paypal' ||
    gateway === 'venmo' ||
    gateway === 'authorize_net'
  );
}

function money(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

export function buildChargePlan(params: {
  gateway: string;
  timing: PaymentTiming;
  depositPercent: number;
  totalCents: number;
  currency?: string;
}): ChargePlan {
  const currency = params.currency ?? 'USD';
  const total = Math.max(0, Math.round(params.totalCents));
  const percent = Math.min(100, Math.max(0, Math.round(params.depositPercent)));
  const holdsFunds = supportsAuthorize(params.gateway);

  if (params.gateway === 'pay_at_studio') {
    return {
      timing: 'pay_at_pickup',
      mode: 'none',
      amountCents: 0,
      depositPercent: percent,
      holdsFunds: false,
      note: 'Pay at the studio after the visit.',
    };
  }

  if (params.timing === 'pay_at_pickup') {
    return {
      timing: 'pay_at_pickup',
      mode: 'none',
      amountCents: 0,
      depositPercent: percent,
      holdsFunds: false,
      note: `Nothing to pay now. The studio takes the full amount at pickup (${money(total, currency)}).`,
    };
  }

  if (params.timing === 'authorize') {
    if (!holdsFunds) {
      return {
        timing: 'authorize',
        mode: 'none',
        amountCents: 0,
        depositPercent: percent,
        holdsFunds: false,
        note: `Nothing to pay now. This method cannot hold money for pickup, so the studio takes the full amount at pickup (${money(total, currency)}).`,
      };
    }
    return {
      timing: 'authorize',
      mode: 'authorize',
      amountCents: total,
      depositPercent: percent,
      holdsFunds: true,
      note: `We hold ${money(total, currency)} on your card now. We charge it when you pick up your dog.`,
    };
  }

  // pay_now: a deposit share when one is set, otherwise the full total.
  if (percent > 0 && percent < 100) {
    const amountCents = Math.max(1, Math.round((total * percent) / 100));
    return {
      timing: 'pay_now',
      mode: 'deposit',
      amountCents,
      depositPercent: percent,
      holdsFunds,
      note: `Pay a ${percent}% deposit now (${money(amountCents, currency)}). The rest is due at pickup (${money(total - amountCents, currency)}).`,
    };
  }

  return {
    timing: 'pay_now',
    mode: 'full',
    amountCents: total,
    depositPercent: percent,
    holdsFunds,
    note: `Pay the full amount now (${money(total, currency)}).`,
  };
}
