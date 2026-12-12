import crypto from 'node:crypto';
import { getSecret } from '../secrets.ts';

/**
 * Stripe Checkout through the REST API, no SDK needed.
 * Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in the admin panel or the environment.
 */
export async function isStripeConfigured(): Promise<boolean> {
  return Boolean(await getSecret('STRIPE_SECRET_KEY'));
}

export interface CheckoutSession {
  id: string;
  url: string;
}

export async function createCheckoutSession({
  bookingId,
  bookingCode,
  amountCents,
  currency,
  description,
  customerEmail,
  origin,
  paymentKind,
  authorizeOnly,
}: {
  bookingId: number;
  bookingCode: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail: string;
  origin: string;
  /** 'deposit' when only the deposit is charged now. */
  paymentKind: 'full' | 'deposit';
  /** Hold the money now and capture it at pickup. */
  authorizeOnly?: boolean;
}): Promise<CheckoutSession | null> {
  const key = await getSecret('STRIPE_SECRET_KEY');
  if (!key) return null;

  const body = new URLSearchParams();
  body.set('mode', 'payment');
  body.set('success_url', `${origin}/booking?paid=1&code=${encodeURIComponent(bookingCode)}`);
  body.set('cancel_url', `${origin}/booking?paid=0&code=${encodeURIComponent(bookingCode)}`);
  body.set('customer_email', customerEmail);
  body.set('client_reference_id', String(bookingId));
  body.set('metadata[bookingId]', String(bookingId));
  body.set('metadata[bookingCode]', bookingCode);
  body.set('metadata[paymentKind]', paymentKind);
  body.set('line_items[0][quantity]', '1');
  body.set('line_items[0][price_data][currency]', currency.toLowerCase());
  body.set('line_items[0][price_data][unit_amount]', String(Math.max(0, Math.round(amountCents))));
  body.set('line_items[0][price_data][product_data][name]', description.slice(0, 200));
  // A manual capture leaves the money on hold until the studio takes it.
  if (authorizeOnly) body.set('payment_intent_data[capture_method]', 'manual');

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.id || !data.url) {
      console.error('Stripe checkout error:', data.error?.message ?? res.status);
      return null;
    }
    return { id: data.id, url: data.url };
  } catch (error) {
    console.error('Stripe checkout request failed:', error);
    return null;
  }
}

/** Releases a hold without taking money. */
export async function cancelStripeHold({
  reference,
}: {
  reference: string;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  const key = await getSecret('STRIPE_SECRET_KEY');
  if (!key) return { ok: false, error: 'The Stripe key is missing.' };
  if (!/^pi_[A-Za-z0-9_]+$/.test(reference)) {
    return { ok: false, error: 'This booking has no Stripe hold to release.' };
  }

  try {
    const res = await fetch(
      `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(reference)}/cancel`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'cancellation_reason=requested_by_customer',
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      error?: { message?: string };
    };
    if (!res.ok || data.status !== 'canceled') {
      return { ok: false, error: data.error?.message ?? `Stripe answered ${res.status}.` };
    }
    return { ok: true, reference: data.id ?? reference };
  } catch (error) {
    console.error('Stripe hold release failed:', error);
    return { ok: false, error: 'The Stripe hold could not be released.' };
  }
}

/** Captures a hold made with a manual capture checkout. */
export async function captureStripePayment({
  reference,
  amountCents,
}: {
  reference: string;
  amountCents: number;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  const key = await getSecret('STRIPE_SECRET_KEY');
  if (!key) return { ok: false, error: 'The Stripe key is missing.' };
  if (!/^pi_[A-Za-z0-9_]+$/.test(reference)) {
    return { ok: false, error: 'This booking has no Stripe hold to charge.' };
  }

  try {
    const body = new URLSearchParams();
    if (amountCents > 0) body.set('amount_to_capture', String(Math.round(amountCents)));
    const res = await fetch(
      `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(reference)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      error?: { message?: string };
    };
    if (!res.ok || data.status !== 'succeeded') {
      return { ok: false, error: data.error?.message ?? `Stripe answered ${res.status}.` };
    }
    return { ok: true, reference: data.id ?? reference };
  } catch (error) {
    console.error('Stripe capture failed:', error);
    return { ok: false, error: 'The Stripe charge did not go through.' };
  }
}

/**
 * Sends money back to the card. The reference is the PaymentIntent (pi_...)
 * or the Charge (ch_...) that the webhook saved.
 */
export async function refundStripePayment({
  reference,
  amountCents,
}: {
  reference: string;
  amountCents: number;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  const key = await getSecret('STRIPE_SECRET_KEY');
  if (!key) return { ok: false, error: 'The Stripe key is missing.' };
  if (!/^(pi|ch)_[A-Za-z0-9_]+$/.test(reference)) {
    return { ok: false, error: 'This booking has no Stripe payment to refund.' };
  }

  const body = new URLSearchParams();
  body.set('amount', String(Math.max(1, Math.round(amountCents))));
  if (reference.startsWith('ch_')) body.set('charge', reference);
  else body.set('payment_intent', reference);

  try {
    const res = await fetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      return { ok: false, error: data.error?.message ?? `Stripe answered ${res.status}.` };
    }
    return { ok: true, reference: data.id };
  } catch (error) {
    console.error('Stripe refund failed:', error);
    return { ok: false, error: 'The Stripe refund did not go through.' };
  }
}

/** Verifies the Stripe-Signature header (t=...,v1=...). */
export function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
): boolean {
  if (!header) return false;
  const parts = header.split(',').reduce<Record<string, string>>((acc, part) => {
    const [k, v] = part.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});
  const timestamp = parts['t'];
  const signature = parts['v1'];
  if (!timestamp || !signature) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
