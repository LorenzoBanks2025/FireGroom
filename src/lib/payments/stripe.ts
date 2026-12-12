import crypto from 'node:crypto';
import { getSecret } from '../secrets.ts';

/**
 * Stripe Checkout through the REST API, no SDK needed.
 * Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in the admin panel or the environment.
 */
export const CARD_GATEWAYS = ['stripe', 'paypal', 'authorize_net'] as const;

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
}: {
  bookingId: number;
  bookingCode: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail: string;
  origin: string;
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
  body.set('line_items[0][quantity]', '1');
  body.set('line_items[0][price_data][currency]', currency.toLowerCase());
  body.set('line_items[0][price_data][unit_amount]', String(Math.max(0, Math.round(amountCents))));
  body.set('line_items[0][price_data][product_data][name]', description.slice(0, 200));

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
