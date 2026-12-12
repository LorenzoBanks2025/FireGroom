import { getSecret } from '../secrets.ts';
import type { GatewayCheckoutRequest } from './shared.ts';

/**
 * PayPal Orders v2 through the REST API, no SDK needed.
 *
 * Venmo has no separate merchant API. Venmo is a PayPal funding source, so the
 * Venmo gateway uses this same checkout and the buyer picks Venmo on the
 * PayPal page.
 */
const SANDBOX_BASE = 'https://api-m.sandbox.paypal.com';
const LIVE_BASE = 'https://api-m.paypal.com';

function baseUrl(sandbox: boolean): string {
  return sandbox ? SANDBOX_BASE : LIVE_BASE;
}

/** Client-credentials token, valid for about an hour. */
async function accessToken(sandbox: boolean): Promise<string | null> {
  const [clientId, clientSecret] = await Promise.all([
    getSecret('PAYPAL_CLIENT_ID'),
    getSecret('PAYPAL_CLIENT_SECRET'),
  ]);
  if (!clientId || !clientSecret) return null;

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  try {
    const res = await fetch(`${baseUrl(sandbox)}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as { access_token?: string };
    if (!res.ok || !data.access_token) {
      console.error('PayPal token error:', res.status);
      return null;
    }
    return data.access_token;
  } catch (error) {
    console.error('PayPal token request failed:', error);
    return null;
  }
}

/**
 * Creates one order and returns the page where the buyer approves it.
 * Returns null when the keys are missing or PayPal refuses the request.
 */
export async function createPaypalCheckout(
  request: GatewayCheckoutRequest,
): Promise<string | null> {
  const token = await accessToken(request.sandbox);
  if (!token) return null;

  const origin = request.origin.replace(/\/+$/, '');
  const code = encodeURIComponent(request.bookingCode);
  const sandboxFlag = request.sandbox ? '1' : '0';

  const body = {
    // AUTHORIZE holds the money on the payer's card until the studio takes it.
    intent: request.authorizeOnly ? 'AUTHORIZE' : 'CAPTURE',
    purchase_units: [
      {
        reference_id: 'default',
        // PayPal sends custom_id back on capture, so we can match the booking.
        custom_id: request.bookingCode,
        description: request.description.slice(0, 127),
        amount: {
          currency_code: request.currency.toUpperCase(),
          value: (Math.max(0, Math.round(request.amountCents)) / 100).toFixed(2),
        },
      },
    ],
    payment_source: {
      paypal: {
        experience_context: {
          brand_name: 'FireGroom',
          locale: 'en-US',
          shipping_preference: 'NO_SHIPPING',
          user_action: 'PAY_NOW',
          return_url: `${origin}/api/payments/paypal/return?code=${code}&sandbox=${sandboxFlag}${request.authorizeOnly ? '&auth=1' : ''}`,
          cancel_url: `${origin}/booking?code=${code}&payment=failed`,
        },
      },
    },
  };

  try {
    const res = await fetch(`${baseUrl(request.sandbox)}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      links?: Array<{ href?: string; rel?: string }>;
      message?: string;
    };
    if (!res.ok || !data.id) {
      console.error('PayPal order error:', data.message ?? res.status);
      return null;
    }

    const links = data.links ?? [];
    const approve =
      links.find((link) => link.rel === 'payer-action') ??
      links.find((link) => link.rel === 'approve');
    if (!approve?.href) {
      console.error('PayPal order has no approval link.');
      return null;
    }
    return approve.href;
  } catch (error) {
    console.error('PayPal order request failed:', error);
    return null;
  }
}

/**
 * Sends a capture back to the buyer's PayPal balance or card. A full or part
 * amount is allowed. The capture id comes from the first capture.
 */
export async function refundPaypalCapture({
  captureId,
  amountCents,
  currency,
  sandbox,
}: {
  captureId: string;
  amountCents: number;
  currency: string;
  sandbox: boolean;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(captureId)) {
    return { ok: false, error: 'This booking has no PayPal payment to refund.' };
  }
  const token = await accessToken(sandbox);
  if (!token) return { ok: false, error: 'The PayPal keys are missing.' };

  try {
    const res = await fetch(
      `${baseUrl(sandbox)}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: {
            value: (Math.max(1, Math.round(amountCents)) / 100).toFixed(2),
            currency_code: currency.toUpperCase(),
          },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      message?: string;
    };
    if (!res.ok || !data.id) {
      return { ok: false, error: data.message ?? `PayPal answered ${res.status}.` };
    }
    return { ok: true, reference: data.id };
  } catch (error) {
    console.error('PayPal refund failed:', error);
    return { ok: false, error: 'The PayPal refund did not go through.' };
  }
}

/** Places the hold on an approved AUTHORIZE order. No money moves yet. */
export async function authorizePaypalOrder({
  orderId,
  sandbox,
}: {
  orderId: string;
  sandbox: boolean;
}): Promise<PaypalCaptureResult> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(orderId)) {
    return { ok: false, reason: 'Bad order id.' };
  }
  const token = await accessToken(sandbox);
  if (!token) return { ok: false, reason: 'PayPal keys are missing.' };

  try {
    const res = await fetch(
      `${baseUrl(sandbox)}/v2/checkout/orders/${encodeURIComponent(orderId)}/authorize`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      purchase_units?: Array<{
        custom_id?: string;
        payments?: {
          authorizations?: Array<{
            id?: string;
            status?: string;
            amount?: { value?: string };
          }>;
        };
      }>;
      message?: string;
    };
    if (!res.ok) {
      return { ok: false, reason: data.message ?? `PayPal answered ${res.status}.` };
    }
    const unit = data.purchase_units?.[0];
    const authorization = unit?.payments?.authorizations?.[0];
    if (!authorization?.id) {
      return { ok: false, reason: 'PayPal did not return an authorization.' };
    }
    const value = Number(authorization.amount?.value ?? '0');
    return {
      ok: true,
      code: unit?.custom_id,
      captureId: authorization.id,
      amountCents: Number.isFinite(value) ? Math.round(value * 100) : undefined,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'PayPal authorization failed.',
    };
  }
}

/** Releases a PayPal hold without taking money. */
export async function voidPaypalAuthorization({
  authorizationId,
  sandbox,
}: {
  authorizationId: string;
  sandbox: boolean;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(authorizationId)) {
    return { ok: false, error: 'This booking has no PayPal hold to release.' };
  }
  const token = await accessToken(sandbox);
  if (!token) return { ok: false, error: 'The PayPal keys are missing.' };

  try {
    const res = await fetch(
      `${baseUrl(sandbox)}/v2/payments/authorizations/${encodeURIComponent(authorizationId)}/void`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      return { ok: false, error: data.message ?? `PayPal answered ${res.status}.` };
    }
    return { ok: true, reference: authorizationId };
  } catch (error) {
    console.error('PayPal hold release failed:', error);
    return { ok: false, error: 'The PayPal hold could not be released.' };
  }
}

/** Captures a hold at pickup. */
export async function capturePaypalAuthorization({
  authorizationId,
  amountCents,
  currency,
  sandbox,
}: {
  authorizationId: string;
  amountCents: number;
  currency: string;
  sandbox: boolean;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(authorizationId)) {
    return { ok: false, error: 'This booking has no PayPal hold to charge.' };
  }
  const token = await accessToken(sandbox);
  if (!token) return { ok: false, error: 'The PayPal keys are missing.' };

  try {
    const res = await fetch(
      `${baseUrl(sandbox)}/v2/payments/authorizations/${encodeURIComponent(authorizationId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: {
            value: (Math.max(1, Math.round(amountCents)) / 100).toFixed(2),
            currency_code: currency.toUpperCase(),
          },
          final_capture: true,
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      message?: string;
    };
    if (!res.ok || !data.id) {
      return { ok: false, error: data.message ?? `PayPal answered ${res.status}.` };
    }
    return { ok: true, reference: data.id };
  } catch (error) {
    console.error('PayPal capture of a hold failed:', error);
    return { ok: false, error: 'The PayPal charge did not go through.' };
  }
}

export interface PaypalCaptureResult {
  ok: boolean;
  /** The booking code PayPal stored on the order. */
  code?: string;
  /** Capture id, used later for a refund. */
  captureId?: string;
  /** The amount PayPal actually took, in cents. */
  amountCents?: number;
  reason?: string;
}

/**
 * Captures an approved order. The caller must compare the returned code with
 * the booking it expects before it marks anything paid.
 */
export async function capturePaypalOrder({
  orderId,
  sandbox,
}: {
  orderId: string;
  sandbox: boolean;
}): Promise<PaypalCaptureResult> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(orderId)) {
    return { ok: false, reason: 'Bad order id.' };
  }

  const token = await accessToken(sandbox);
  if (!token) return { ok: false, reason: 'PayPal keys are missing.' };

  try {
    const res = await fetch(
      `${baseUrl(sandbox)}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      purchase_units?: Array<{
        custom_id?: string;
        payments?: {
          captures?: Array<{
            id?: string;
            status?: string;
            amount?: { value?: string; currency_code?: string };
          }>;
        };
      }>;
      message?: string;
    };
    if (!res.ok) {
      return { ok: false, reason: data.message ?? `PayPal answered ${res.status}.` };
    }

    const unit = data.purchase_units?.[0];
    const capture = unit?.payments?.captures?.[0];
    if (data.status !== 'COMPLETED' || capture?.status !== 'COMPLETED') {
      return {
        ok: false,
        reason: `Payment is ${capture?.status ?? data.status ?? 'unknown'}.`,
      };
    }

    const value = Number(capture?.amount?.value ?? '0');
    return {
      ok: true,
      code: unit?.custom_id,
      captureId: capture?.id,
      amountCents: Number.isFinite(value) ? Math.round(value * 100) : undefined,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'PayPal capture failed.',
    };
  }
}
