import crypto from 'node:crypto';
import { getSecret } from '../secrets.ts';
import type { GatewayCheckoutRequest } from './shared.ts';

/**
 * Cash App Pay through Square.
 *
 * A studio cannot call the Cash App Pay Partner API directly: that API is for
 * payment providers and platforms, not for merchants. Square is an approved
 * Cash App Pay provider, so the studio connects a Square account and Square
 * shows the Cash App button and moves the money.
 */
const LIVE_HOST = 'https://connect.squareup.com';
const SANDBOX_HOST = 'https://connect.squareupsandbox.com';
const SQUARE_VERSION = '2025-10-16';

interface PaymentLinkResponse {
  payment_link?: { url?: string; long_url?: string };
  errors?: Array<{ code?: string; detail?: string }>;
}

export async function isCashAppConfigured(): Promise<boolean> {
  const [token, location] = await Promise.all([
    getSecret('SQUARE_ACCESS_TOKEN'),
    getSecret('SQUARE_LOCATION_ID'),
  ]);
  return Boolean(token && location);
}

/**
 * Makes a Square hosted checkout link that accepts Cash App Pay.
 * Returns null when the keys are missing or Square refuses the request.
 */
export async function createCashAppCheckout(
  request: GatewayCheckoutRequest,
): Promise<string | null> {
  const [token, locationId] = await Promise.all([
    getSecret('SQUARE_ACCESS_TOKEN'),
    getSecret('SQUARE_LOCATION_ID'),
  ]);
  if (!token || !locationId) return null;

  const host = request.sandbox ? SANDBOX_HOST : LIVE_HOST;
  const body = {
    idempotency_key: crypto.randomUUID(),
    quick_pay: {
      name: request.description.slice(0, 120) || `Booking ${request.bookingCode}`,
      price_money: {
        amount: Math.max(1, Math.round(request.amountCents)),
        currency: request.currency.toUpperCase(),
      },
      location_id: locationId,
    },
    checkout_options: {
      redirect_url: `${request.origin.replace(/\/+$/, '')}/api/payments/cashapp/return?code=${encodeURIComponent(request.bookingCode)}`,
      ask_for_shipping_address: false,
      // Cash App Pay only. Square checkout always offers card as well.
      accepted_payment_methods: {
        apple_pay: false,
        google_pay: false,
        cash_app_pay: true,
        afterpay_clearpay: false,
        bank_account: false,
      },
    },
    pre_populated_data: { buyer_email: request.customerEmail },
    payment_note: `${request.bookingCode} ${request.description}`.slice(0, 500),
  };

  try {
    const res = await fetch(`${host}/v2/online-checkout/payment-links`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Square-Version': SQUARE_VERSION,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    const data = (await res.json().catch(() => ({}))) as PaymentLinkResponse;
    if (!res.ok) {
      const reason = data.errors?.map((e) => e.code).filter(Boolean).join(', ');
      console.error('Square payment link error:', res.status, reason ?? 'unknown error');
      return null;
    }

    return data.payment_link?.long_url ?? data.payment_link?.url ?? null;
  } catch (error) {
    console.error('Square payment link request failed:', error);
    return null;
  }
}

/**
 * Square signs the raw body together with the notification URL:
 * base64(HMAC-SHA256(signatureKey, notificationUrl + rawBody)).
 */
export function verifySquareSignature(
  rawBody: string,
  signatureHeader: string | null,
  signatureKey: string,
  notificationUrl: string,
): boolean {
  if (!signatureHeader || !signatureKey || !notificationUrl) return false;

  const expected = crypto
    .createHmac('sha256', signatureKey)
    .update(notificationUrl + rawBody)
    .digest();
  const received = Buffer.from(signatureHeader, 'base64');
  if (received.length !== expected.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

/** Everything a Square payment event gives us, for settlement and disputes. */
export interface SquarePaymentEvent {
  code: string | null;
  amountCents: number;
  paymentId: string;
  eventId: string;
  type: string;
  disputed: boolean;
}

/** Reads one Square event. Returns null when it is not a payment or dispute. */
export function parseSquareEvent(rawBody: string): SquarePaymentEvent | null {
  let event: {
    type?: string;
    event_id?: string;
    data?: {
      object?: {
        payment?: {
          id?: string;
          status?: string;
          note?: string;
          reference_id?: string;
          amount_money?: { amount?: number; currency?: string };
        };
        order?: { reference_id?: string };
        dispute?: { payment_id?: string; amount_money?: { amount?: number } };
      };
    };
  };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return null;
  }

  const type = event.type ?? '';
  const object = event.data?.object;
  if (!type) return null;

  if (type.startsWith('dispute.')) {
    return {
      code: null,
      amountCents: Math.round(Number(object?.dispute?.amount_money?.amount ?? 0)),
      paymentId: object?.dispute?.payment_id ?? '',
      eventId: event.event_id ?? '',
      type,
      disputed: true,
    };
  }

  if (!type.startsWith('payment.')) return null;
  const payment = object?.payment;
  if (!payment || payment.status !== 'COMPLETED') return null;

  const haystack = [payment.note, payment.reference_id, object?.order?.reference_id]
    .filter(Boolean)
    .join(' ');
  const match = /FG-[0-9]{4}/.exec(haystack);

  return {
    code: match ? match[0] : null,
    amountCents: Math.round(Number(payment.amount_money?.amount ?? 0)),
    paymentId: payment.id ?? '',
    eventId: event.event_id ?? '',
    type,
    disputed: false,
  };
}

/** Sends a Square payment back to the buyer, in full or in part. */
export async function refundSquarePayment({
  paymentId,
  amountCents,
  currency,
  sandbox,
}: {
  paymentId: string;
  amountCents: number;
  currency: string;
  sandbox: boolean;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  const token = await getSecret('SQUARE_ACCESS_TOKEN');
  if (!token) return { ok: false, error: 'The Square token is missing.' };
  if (!paymentId) {
    return { ok: false, error: 'This booking has no Square payment to refund.' };
  }

  try {
    const res = await fetch(`${sandbox ? SANDBOX_HOST : LIVE_HOST}/v2/refunds`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Square-Version': SQUARE_VERSION,
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        payment_id: paymentId,
        amount_money: {
          amount: Math.max(1, Math.round(amountCents)),
          currency: currency.toUpperCase(),
        },
        reason: 'Studio refund',
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      refund?: { id?: string; status?: string };
      errors?: Array<{ code?: string; detail?: string }>;
    };
    if (!res.ok || !data.refund?.id) {
      return {
        ok: false,
        error: data.errors?.[0]?.detail ?? `Square answered ${res.status}.`,
      };
    }
    return { ok: true, reference: data.refund.id };
  } catch (error) {
    console.error('Square refund failed:', error);
    return { ok: false, error: 'The Square refund did not go through.' };
  }
}

/**
 * The booking code of a completed Cash App payment, or null.
 * The note we set on the checkout link comes back on the payment.
 */
export function paidBookingCode(rawBody: string): string | null {
  let event: {
    type?: string;
    data?: {
      object?: {
        payment?: { status?: string; note?: string; reference_id?: string };
        order?: { reference_id?: string };
      };
    };
  };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return null;
  }

  if (!event.type?.startsWith('payment.')) return null;
  const payment = event.data?.object?.payment;
  if (payment?.status !== 'COMPLETED') return null;

  const haystack = [
    payment?.note,
    payment?.reference_id,
    event.data?.object?.order?.reference_id,
  ]
    .filter(Boolean)
    .join(' ');
  const match = /FG-[0-9]{4}/.exec(haystack);
  return match ? match[0] : null;
}
