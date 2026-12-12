import crypto from 'node:crypto';
import { getSecret } from '../secrets.ts';

/**
 * Authorize.net Accept Hosted.
 *
 * The studio's API login ID and transaction key make a short-lived form token.
 * The client then posts that token to Authorize.net, fills the hosted card
 * form, and Authorize.net charges the card. This server never sees a card
 * number, so the studio stays out of card-data scope.
 */
export const AUTHORIZE_NET_SANDBOX_API = 'https://apitest.authorize.net/xml/v1/request.api';
export const AUTHORIZE_NET_LIVE_API = 'https://api.authorize.net/xml/v1/request.api';
export const AUTHORIZE_NET_SANDBOX_PAYMENT_PAGE = 'https://test.authorize.net/payment/payment';
export const AUTHORIZE_NET_LIVE_PAYMENT_PAGE = 'https://accept.authorize.net/payment/payment';

/** The booking codes this app creates, for example FG-1042. */
export const BOOKING_CODE_PATTERN = /^FG-\d{4}$/;

/** The exact JSON body that Accept Hosted expects. */
export function hostedPaymentPageRequest(params: {
  loginId: string;
  transactionKey: string;
  amountCents: number;
  currency: string;
  bookingCode: string;
  description: string;
  customerEmail: string;
  origin: string;
  /** Hold the money now; capture it with a prior-auth capture at pickup. */
  authorizeOnly?: boolean;
}): Record<string, unknown> {
  const transactionType = params.authorizeOnly
    ? 'authOnlyTransaction'
    : 'authCaptureTransaction';
  const {
    loginId,
    transactionKey,
    amountCents,
    bookingCode,
    description,
    customerEmail,
    origin,
  } = params;
  const base = origin.replace(/\/+$/, '');
  const code = encodeURIComponent(bookingCode);

  const transactionRequest: Record<string, unknown> = {
    transactionType,
    amount: (Math.max(1, Math.round(amountCents)) / 100).toFixed(2),
    order: { invoiceNumber: bookingCode, description: description.slice(0, 255) },
  };
  if (customerEmail) {
    transactionRequest['customer'] = { email: customerEmail };
  }

  return {
    getHostedPaymentPageRequest: {
      merchantAuthentication: { name: loginId, transactionKey },
      transactionRequest,
      hostedPaymentSettings: {
        setting: [
          {
            settingName: 'hostedPaymentReturnOptions',
            settingValue: JSON.stringify({
              showReceipt: false,
              url: `${base}/api/payments/authorize-net/return?code=${code}`,
              urlText: 'Return to the studio',
              cancelUrl: `${base}/booking?code=${code}&payment=failed`,
              cancelUrlText: 'Cancel',
            }),
          },
          {
            settingName: 'hostedPaymentButtonOptions',
            settingValue: JSON.stringify({ text: 'Pay now' }),
          },
          {
            settingName: 'hostedPaymentOrderOptions',
            settingValue: JSON.stringify({ show: false }),
          },
          {
            settingName: 'hostedPaymentPaymentOptions',
            settingValue: JSON.stringify({
              cardCodeRequired: true,
              showCreditCard: true,
              showBankAccount: false,
            }),
          },
        ],
      },
    },
  };
}

/** The page that shows the hosted form. The token is valid for 15 minutes. */
export function hostedPaymentPageUrl(sandbox: boolean): string {
  return sandbox ? AUTHORIZE_NET_SANDBOX_PAYMENT_PAGE : AUTHORIZE_NET_LIVE_PAYMENT_PAGE;
}

/** Asks Authorize.net for the form token. Returns null when the call fails. */
export async function requestHostedToken({
  sandbox,
  body,
}: {
  sandbox: boolean;
  body: Record<string, unknown>;
}): Promise<string | null> {
  try {
    const res = await fetch(sandbox ? AUTHORIZE_NET_SANDBOX_API : AUTHORIZE_NET_LIVE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      messages?: { resultCode?: string; message?: Array<{ code?: string; text?: string }> };
    };
    if (!res.ok || !data.token) {
      const detail = data.messages?.message?.[0]?.text ?? `HTTP ${res.status}`;
      console.error('Authorize.net form token error:', detail);
      return null;
    }
    return data.token;
  } catch (error) {
    console.error('Authorize.net form token request failed:', error);
    return null;
  }
}

/**
 * Authorize.net signs each webhook with HMAC-SHA512 of the raw body, keyed
 * with the signature key, and sends it as `X-ANET-Signature: sha512=<hex>`.
 */
export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  signatureKey: string,
): boolean {
  if (!rawBody || !header || !signatureKey) return false;
  const provided = header.trim().replace(/^sha512=/i, '');
  if (!/^[a-f0-9]+$/i.test(provided)) return false;
  const expected = crypto.createHmac('sha512', signatureKey).update(rawBody).digest('hex');

  // Compare the two hex digests without leaking the position of a bad byte.
  const left = Buffer.from(expected, 'hex');
  const right = Buffer.from(provided, 'hex');
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/** The parts of an approved Authorize.net event we need to settle a booking. */
export interface AuthorizeNetPayment {
  code: string | null;
  amountCents: number;
  transactionId: string;
  eventId: string;
  type: string;
}

/** Reads one Authorize.net webhook body. A decline returns null. */
export function parseAuthorizeNetEvent(rawBody: string): AuthorizeNetPayment | null {
  let parsed: {
    eventType?: string;
    notificationId?: string;
    payload?: {
      id?: string;
      responseCode?: string;
      authAmount?: number | string;
      settleAmount?: number | string;
      invoiceNumber?: string;
    };
  };
  try {
    parsed = JSON.parse(rawBody) as typeof parsed;
  } catch {
    return null;
  }
  const payload = parsed.payload;
  if (!payload) return null;
  if (String(payload.responseCode ?? '') !== '1') {
    if (!/"responseCode"\s*:\s*"1"/.test(rawBody)) return null;
  }

  const rawAmount = Number(payload.settleAmount ?? payload.authAmount ?? 0);
  const invoice = (payload.invoiceNumber ?? '').trim().toUpperCase();
  const code = BOOKING_CODE_PATTERN.test(invoice)
    ? invoice
    : (rawBody.match(/\bFG-\d{4}\b/)?.[0]?.toUpperCase() ?? null);

  return {
    code,
    amountCents: Number.isFinite(rawAmount) ? Math.round(rawAmount * 100) : 0,
    transactionId: payload.id ?? '',
    eventId: parsed.notificationId ?? payload.id ?? '',
    type: parsed.eventType ?? '',
  };
}

/** Takes the money from an auth-only transaction at pickup. */
export async function captureAuthorizeNetTransaction({
  sandbox,
  transactionId,
  amountCents,
}: {
  sandbox: boolean;
  transactionId: string;
  amountCents: number;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!/^[0-9]{6,24}$/.test(transactionId)) {
    return { ok: false, error: 'This booking has no Authorize.net hold to charge.' };
  }
  const [loginId, transactionKey] = await Promise.all([
    getSecret('AUTHORIZE_NET_API_LOGIN_ID'),
    getSecret('AUTHORIZE_NET_TRANSACTION_KEY'),
  ]);
  if (!loginId || !transactionKey) {
    return { ok: false, error: 'The Authorize.net keys are missing.' };
  }

  try {
    const res = await fetch(sandbox ? AUTHORIZE_NET_SANDBOX_API : AUTHORIZE_NET_LIVE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        createTransactionRequest: {
          merchantAuthentication: { name: loginId, transactionKey },
          transactionRequest: {
            transactionType: 'priorAuthCaptureTransaction',
            amount: (Math.max(1, Math.round(amountCents)) / 100).toFixed(2),
            refTransId: transactionId,
          },
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      transactionResponse?: { transId?: string; responseCode?: string; messages?: Array<{ description?: string }> };
      messages?: { resultCode?: string; message?: Array<{ text?: string }> };
    };
    if (data.transactionResponse?.responseCode === '1') {
      return { ok: true, reference: data.transactionResponse.transId ?? transactionId };
    }
    const detail =
      data.transactionResponse?.messages?.[0]?.description ??
      data.messages?.message?.[0]?.text ??
      `HTTP ${res.status}`;
    return { ok: false, error: `Authorize.net could not charge the hold (${detail}).` };
  } catch (error) {
    console.error('Authorize.net prior-auth capture failed:', error);
    return { ok: false, error: 'The Authorize.net charge did not go through.' };
  }
}

/**
 * Voids an unsettled transaction. A settled card payment must be refunded in
 * the Authorize.net portal, because a card refund needs the card digits that
 * this app never stores.
 */
export async function voidAuthorizeNetTransaction({
  sandbox,
  transactionId,
}: {
  sandbox: boolean;
  transactionId: string;
}): Promise<{ ok: boolean; reference?: string; error?: string }> {
  if (!/^[0-9]{6,24}$/.test(transactionId)) {
    return { ok: false, error: 'This booking has no Authorize.net transaction to void.' };
  }
  const [loginId, transactionKey] = await Promise.all([
    getSecret('AUTHORIZE_NET_API_LOGIN_ID'),
    getSecret('AUTHORIZE_NET_TRANSACTION_KEY'),
  ]);
  if (!loginId || !transactionKey) {
    return { ok: false, error: 'The Authorize.net keys are missing.' };
  }

  try {
    const res = await fetch(sandbox ? AUTHORIZE_NET_SANDBOX_API : AUTHORIZE_NET_LIVE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        createTransactionRequest: {
          merchantAuthentication: { name: loginId, transactionKey },
          transactionRequest: { transactionType: 'voidTransaction', refTransId: transactionId },
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      transactionResponse?: { transId?: string; responseCode?: string };
      messages?: { resultCode?: string; message?: Array<{ text?: string }> };
    };
    if (data.transactionResponse?.responseCode === '1' || data.messages?.resultCode === 'Ok') {
      return {
        ok: true,
        reference: data.transactionResponse?.transId ?? transactionId,
      };
    }
    const detail = data.messages?.message?.[0]?.text ?? `HTTP ${res.status}`;
    return {
      ok: false,
      error: `Authorize.net could not void this charge (${detail}). Refund it in the Authorize.net portal.`,
    };
  } catch (error) {
    console.error('Authorize.net void failed:', error);
    return { ok: false, error: 'The Authorize.net void did not go through.' };
  }
}

/**
 * The booking code of an approved payment, or null. Only a body with an
 * approval response code counts, so a cancelled attempt can never mark a
 * booking paid.
 */
export function approvedInvoiceNumber(rawBody: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }

  const event = parsed as {
    payload?: { responseCode?: string; invoiceNumber?: string };
  };
  const payload = event.payload;
  if (!payload) return null;
  if (String(payload.responseCode ?? '') !== '1') {
    // Some Authorize.net events carry the approval code in the event type only.
    if (!/"responseCode"\s*:\s*"1"/.test(rawBody)) return null;
  }

  const invoice = (payload.invoiceNumber ?? '').trim().toUpperCase();
  if (BOOKING_CODE_PATTERN.test(invoice)) return invoice;

  const match = rawBody.match(/\bFG-\d{4}\b/);
  return match?.[0]?.toUpperCase() ?? null;
}
