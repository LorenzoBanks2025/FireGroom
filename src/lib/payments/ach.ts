import crypto from 'node:crypto';
import { getSecret } from '../secrets.ts';
import type { GatewayCheckoutRequest } from './shared.ts';

/**
 * ACH bank debit through GoCardless.
 *
 * The client approves a bank mandate on GoCardless's hosted page. GoCardless
 * then collects the first payment. The app never sees a bank number.
 *
 * Set GOCARDLESS_ACCESS_TOKEN and GOCARDLESS_WEBHOOK_SECRET in the admin
 * panel. Use the sandbox token with the sandbox API.
 */
const API_LIVE = 'https://api.gocardless.com';
const API_SANDBOX = 'https://api-sandbox.gocardless.com';
const API_VERSION = '2015-07-06';

/** Statuses that mean the money is on its way or has arrived. */
const PAID_STATUSES = new Set(['confirmed', 'paid_out']);
/** Statuses that mean the bank is still working on the debit. */
const PROCESSING_STATUSES = new Set(['pending_submission', 'submitted']);

function apiBase(sandbox: boolean): string {
  return sandbox ? API_SANDBOX : API_LIVE;
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
}

/**
 * One call to the GoCardless API. Returns null when the token is missing or
 * the provider answers with an error, so callers never throw to the browser.
 */
async function gcRequest<T>(
  path: string,
  sandbox: boolean,
  options: RequestOptions = {},
): Promise<T | null> {
  const token = await getSecret('GOCARDLESS_ACCESS_TOKEN');
  if (!token) return null;

  const method = options.method ?? 'GET';
  try {
    const res = await fetch(`${apiBase(sandbox)}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'GoCardless-Version': API_VERSION,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as T & {
      error?: { message?: string; code?: string };
    };
    if (!res.ok) {
      console.error(
        'GoCardless API error:',
        path,
        res.status,
        data.error?.message ?? data.error?.code ?? 'unknown',
      );
      return null;
    }
    return data;
  } catch (error) {
    console.error('GoCardless request failed:', path, error);
    return null;
  }
}

export function isPaidStatus(status: string | null): boolean {
  return status !== null && PAID_STATUSES.has(status);
}

export function isProcessingStatus(status: string | null): boolean {
  return status !== null && PROCESSING_STATUSES.has(status);
}

/**
 * Creates a billing request with one ACH payment, then a hosted flow the
 * client can open. Returns the hosted URL.
 */
export async function createAchCheckout(
  request: GatewayCheckoutRequest,
): Promise<string | null> {
  const token = await getSecret('GOCARDLESS_ACCESS_TOKEN');
  if (!token) return null;

  const currency = (request.currency || 'USD').toUpperCase();
  if (currency !== 'USD') {
    // The ACH scheme only moves US dollars.
    console.error('ACH checkout needs USD, received:', currency);
    return null;
  }
  const amount = (Math.max(1, Math.round(request.amountCents)) / 100).toFixed(2);
  const description = `${request.bookingCode} ${request.description}`.slice(0, 200);

  const created = await gcRequest<{ billing_requests?: { id?: string } }>(
    '/billing_requests',
    request.sandbox,
    {
      method: 'POST',
      body: {
        billing_requests: {
          mandate_request: {
            scheme: 'ach',
            currency,
            authorisation_type: 'one_off',
          },
          payment_request: {
            description,
            amount,
            currency,
            scheme: 'ach',
          },
          // Up to three keys. The webhook uses booking_code when it is there.
          metadata: { booking_code: request.bookingCode },
        },
      },
    },
  );

  const billingRequestId = created?.billing_requests?.id;
  if (!billingRequestId) return null;

  const origin = request.origin.replace(/\/+$/, '');
  // The flow carries the booking code and the request id back to us, so the
  // return page needs no extra state.
  const redirectUri =
    `${origin}/api/payments/ach/return?code=${encodeURIComponent(request.bookingCode)}` +
    `&billing_request=${encodeURIComponent(billingRequestId)}` +
    `&mode=${request.sandbox ? 'sandbox' : 'live'}`;

  const flow = await gcRequest<{
    billing_request_flows?: { authorisation_url?: string };
  }>('/billing_request_flows', request.sandbox, {
    method: 'POST',
    body: {
      billing_request_flows: {
        redirect_uri: redirectUri,
        exit_uri: `${origin}/booking?code=${encodeURIComponent(request.bookingCode)}&payment=failed`,
        links: { billing_request: billingRequestId },
      },
    },
  });

  return flow?.billing_request_flows?.authorisation_url ?? null;
}

/** The current status of one payment, or null when it cannot be read. */
export async function fetchPaymentStatus(params: {
  paymentId: string;
  sandbox: boolean;
}): Promise<string | null> {
  const data = await gcRequest<{ payments?: { status?: string } }>(
    `/payments/${encodeURIComponent(params.paymentId)}`,
    params.sandbox,
  );
  return data?.payments?.status ?? null;
}

/** The payment id that a fulfilled billing request created, if there is one. */
export async function fetchBillingRequestPaymentId(params: {
  billingRequestId: string;
  sandbox: boolean;
}): Promise<string | null> {
  const data = await gcRequest<{
    billing_requests?: { links?: { payment_request?: string } };
  }>(`/billing_requests/${encodeURIComponent(params.billingRequestId)}`, params.sandbox);
  return data?.billing_requests?.links?.payment_request ?? null;
}

/** Compares two hex strings without leaking time. */
function hexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length || a.length % 2 !== 0) return false;
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/**
 * GoCardless signs the raw body with HMAC-SHA256 and sends the hex digest in
 * the Webhook-Signature header.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const received = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return hexEqual(expected, received);
}

/**
 * Finds the payment id inside a webhook body for one action, for example
 * 'confirmed'. Accepts both 'confirmed' and 'payments.confirmed'.
 */
export function paymentIdFromEvent(rawBody: string, eventType: string): string | null {
  let parsed: {
    events?: Array<{
      action?: string;
      resource_type?: string;
      links?: { payment?: string };
    }>;
  };
  try {
    parsed = JSON.parse(rawBody) as typeof parsed;
  } catch {
    return null;
  }

  const wanted = eventType.replace(/^payments\./i, '').toLowerCase();
  for (const event of parsed.events ?? []) {
    if ((event.action ?? '').toLowerCase() !== wanted) continue;
    if (event.resource_type && event.resource_type !== 'payments') continue;
    if (event.links?.payment) return event.links.payment;
  }
  return null;
}

/** The booking code for one payment: metadata first, then the description. */
export function bookingCodeFromPayment(payment: {
  description?: string | null;
  metadata?: Record<string, string> | null;
}): string | null {
  const fromMetadata = payment.metadata?.['booking_code'];
  if (fromMetadata && /^FG-\d{4}$/i.test(fromMetadata.trim())) {
    return fromMetadata.trim().toUpperCase();
  }
  const match = /FG-\d{4}/i.exec(payment.description ?? '');
  return match ? match[0].toUpperCase() : null;
}

/** Cancels a debit that has not reached the bank yet. */
export async function cancelGoCardlessPayment({
  paymentId,
  sandbox,
}: {
  paymentId: string;
  sandbox: boolean;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!paymentId) return { ok: false, error: 'This booking has no bank payment.' };
  const data = await gcRequest<{ payments?: { id?: string; status?: string } }>(
    `/payments/${encodeURIComponent(paymentId)}/actions/cancel`,
    sandbox,
    { method: 'POST', body: {} },
  );
  if (!data?.payments) {
    return { ok: false, error: 'GoCardless could not cancel this debit.' };
  }
  return { ok: true, reference: data.payments.id ?? paymentId };
}

/** Refunds a collected bank payment. The total must be confirmed. */
export async function refundGoCardlessPayment({
  paymentId,
  amountCents,
  totalCents,
  sandbox,
}: {
  paymentId: string;
  amountCents: number;
  totalCents: number;
  sandbox: boolean;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!paymentId) return { ok: false, error: 'This booking has no bank payment.' };
  const data = await gcRequest<{
    refunds?: { id?: string };
    error?: { message?: string; code?: string };
  }>('/refunds', sandbox, {
    method: 'POST',
    body: {
      refunds: {
        amount: (Math.max(1, Math.round(amountCents)) / 100).toFixed(2),
        total_amount_confirmation: (Math.max(1, Math.round(totalCents)) / 100).toFixed(2),
        links: { payment: paymentId },
      },
    },
  });
  if (!data?.refunds?.id) {
    return {
      ok: false,
      error: data?.error?.message ?? 'GoCardless could not refund this payment.',
    };
  }
  return { ok: true, reference: data.refunds.id };
}

/** Reads one payment, for the webhook and the return page. */
export async function fetchPayment(params: {
  paymentId: string;
  sandbox: boolean;
}): Promise<{
  id: string;
  status: string | null;
  description: string | null;
  metadata: Record<string, string> | null;
  amountCents: number;
} | null> {
  const data = await gcRequest<{
    payments?: {
      id?: string;
      status?: string;
      description?: string;
      metadata?: Record<string, string>;
      amount?: string;
    };
  }>(`/payments/${encodeURIComponent(params.paymentId)}`, params.sandbox);
  if (!data?.payments) return null;
  const amount = Number(data.payments.amount ?? 0);
  return {
    id: data.payments.id ?? params.paymentId,
    status: data.payments.status ?? null,
    description: data.payments.description ?? null,
    metadata: data.payments.metadata ?? null,
    amountCents: Number.isFinite(amount) ? Math.round(amount * 100) : 0,
  };
}
