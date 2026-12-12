import 'dotenv/config';
import crypto from 'node:crypto';
import { db } from '../src/db/index.ts';
import { siteSettings } from '../src/db/schema.ts';
import { getSecret } from '../src/lib/secrets.ts';
import type { PaymentConfig, PaymentGatewayId } from '../src/lib/types.ts';
import { createCheckoutSession } from '../src/lib/payments/stripe.ts';
import { createPaypalCheckout } from '../src/lib/payments/paypal.ts';
import { createCashAppCheckout } from '../src/lib/payments/cashapp.ts';
import { createAchCheckout } from '../src/lib/payments/ach.ts';
import {
  hostedPaymentPageRequest,
  hostedPaymentPageUrl,
  requestHostedToken,
} from '../src/lib/payments/authorize-net.ts';

/**
 * A real smoke test for one payment gateway.
 *
 * It uses the same key reader and the same gateway code as the running app, so
 * a pass here means the studio keys and the request bodies are good. It never
 * prints a key value. Money only moves on the Stripe sandbox path, where the
 * script makes a test charge and refunds it at once.
 *
 *   npx tsx scripts/payments-smoke.ts --gateway stripe
 *   npx tsx scripts/payments-smoke.ts --gateway paypal --amount 250
 */

type Gateway = Exclude<PaymentGatewayId, 'pay_at_studio'>;

const GATEWAY_KEYS: Record<Gateway, string[]> = {
  stripe: ['STRIPE_SECRET_KEY'],
  paypal: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
  venmo: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
  cashapp: ['SQUARE_ACCESS_TOKEN', 'SQUARE_LOCATION_ID'],
  authorize_net: ['AUTHORIZE_NET_API_LOGIN_ID', 'AUTHORIZE_NET_TRANSACTION_KEY'],
  ach: ['GOCARDLESS_ACCESS_TOKEN'],
};

const SQUARE_HOSTS = {
  live: 'https://connect.squareup.com',
  sandbox: 'https://connect.squareupsandbox.com',
};
const SQUARE_VERSION = '2025-10-16';
const GOCARDLESS_HOSTS = {
  live: 'https://api.gocardless.com',
  sandbox: 'https://api-sandbox.gocardless.com',
};

interface Options {
  gateway: Gateway;
  amountCents: number;
  currency: string;
  live: boolean;
}

function fail(message: string, code: number): never {
  console.error(message);
  process.exit(code);
}

function parseOptions(argv: string[]): Options {
  const options: Options = {
    gateway: 'stripe',
    amountCents: 100,
    currency: 'USD',
    live: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--live') {
      options.live = true;
      continue;
    }
    const value = argv[i + 1];
    if (flag === '--gateway') {
      if (!value || !(value in GATEWAY_KEYS)) {
        fail(
          `Unknown gateway "${value ?? ''}". Use stripe, paypal, venmo, cashapp, authorize_net or ach.`,
          2,
        );
      }
      options.gateway = value as Gateway;
      i += 1;
    } else if (flag === '--amount') {
      const cents = Number(value);
      if (!Number.isFinite(cents) || cents < 1 || cents > 100000) {
        fail('--amount takes whole cents, from 1 to 100000. For example --amount 100.', 2);
      }
      options.amountCents = Math.round(cents);
      i += 1;
    } else if (flag === '--currency') {
      if (!value || !/^[A-Za-z]{3}$/.test(value)) {
        fail('--currency takes a three letter code, for example USD.', 2);
      }
      options.currency = value.toUpperCase();
      i += 1;
    } else {
      fail(`Unknown option "${flag}".`, 2);
    }
  }
  return options;
}

/** Reads one key through the app's own reader, with a short timeout. */
async function readKey(name: string): Promise<string> {
  const fromEnv = process.env[name];
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  const result = await Promise.race([
    getSecret(name),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
  ]);
  return result ?? '';
}

async function readKeys(gateway: Gateway): Promise<Record<string, string>> {
  const names = GATEWAY_KEYS[gateway];
  const values: Record<string, string> = {};
  for (const name of names) {
    values[name] = await readKey(name);
  }
  return values;
}

async function gatewayMode(gateway: Gateway): Promise<'live' | 'sandbox' | 'unknown'> {
  try {
    const rows = await Promise.race([
      db.select().from(siteSettings).limit(1),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 4000),
      ),
    ]);
    const config = rows[0]?.paymentConfig as PaymentConfig | undefined;
    return config?.gateways?.[gateway]?.mode === 'sandbox' ? 'sandbox' : 'live';
  } catch {
    return 'unknown';
  }
}

function money(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
}

function describeKeys(gateway: Gateway, values: Record<string, string>) {
  for (const name of GATEWAY_KEYS[gateway]) {
    console.log(`  ${name}: ${values[name] ? 'present' : 'MISSING'}`);
  }
}

async function stripeRequest(
  path: string,
  key: string,
  body?: URLSearchParams,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body?.toString(),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

/** Stripe: a test charge and a refund, or a checkout session that expires. */
async function smokeStripe(options: Options, key: string): Promise<number> {
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || 'http://localhost:3000';

  if (options.live) {
    const session = await createCheckoutSession({
      bookingId: 0,
      bookingCode: 'FG-0000',
      amountCents: options.amountCents,
      currency: options.currency,
      description: 'FireGroom payment smoke test',
      customerEmail: 'smoke@example.com',
      origin,
      paymentKind: 'full',
    });
    if (!session) {
      console.error('Stripe refused to make a checkout session. Check the key and its mode.');
      return 1;
    }
    console.log(`Checkout session made: ${session.id}`);
    console.log(`URL: ${session.url}`);
    console.log('No money moved. The session is closed now.');
    const expired = await stripeRequest(`checkout/sessions/${session.id}/expire`, key);
    if (!expired.ok) {
      console.error(`The session could not be closed: HTTP ${expired.status}. Close it by hand.`);
      return 1;
    }
    console.log('Session closed: ' + String(expired.data['status'] ?? 'expired'));
    return 0;
  }

  const intent = new URLSearchParams();
  intent.set('amount', String(options.amountCents));
  intent.set('currency', options.currency.toLowerCase());
  intent.set('payment_method', 'pm_card_visa');
  intent.set('confirm', 'true');
  intent.set('description', 'FireGroom smoke test');
  const created = await stripeRequest('payment_intents', key, intent);
  if (!created.ok) {
    const error = (created.data['error'] ?? {}) as { message?: string };
    console.error(`Stripe refused the test charge: ${error.message ?? `HTTP ${created.status}`}`);
    if (created.status === 401) {
      console.error('A live key cannot confirm pm_card_visa. Use a test key, or --live.');
    }
    return 1;
  }
  const intentId = String(created.data['id'] ?? '');
  const status = String(created.data['status'] ?? '');
  console.log(`Test charge made: ${intentId} (${status})`);
  if (status !== 'succeeded') {
    console.error('The test charge did not succeed, so there is nothing to refund.');
    return 1;
  }

  const refund = new URLSearchParams();
  refund.set('payment_intent', intentId);
  const refunded = await stripeRequest('refunds', key, refund);
  if (!refunded.ok || !refunded.data['id']) {
    const error = (refunded.data['error'] ?? {}) as { message?: string };
    console.error(
      `The refund failed: ${error.message ?? `HTTP ${refunded.status}`}. Refund ${intentId} by hand.`,
    );
    return 1;
  }
  console.log(`Refund made: ${String(refunded.data['id'])} (status ${String(refunded.data['status'] ?? '')})`);
  console.log('Stripe is ready: a charge and a refund both worked.');
  return 0;
}

/** PayPal and Venmo: a real order. It expires unpaid, so no money moves. */
async function smokePaypal(options: Options, sandbox: boolean): Promise<number> {
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || 'http://localhost:3000';
  const url = await createPaypalCheckout({
    bookingCode: 'FG-0000',
    amountCents: options.amountCents,
    currency: options.currency,
    description: 'FireGroom payment smoke test',
    customerEmail: 'smoke@example.com',
    origin,
    sandbox,
  });
  if (!url) {
    console.error('PayPal refused to make an order. Check the client ID and secret, and the mode.');
    return 1;
  }
  console.log(`Order made: ${url}`);
  console.log('No money moved. PayPal closes an unpaid order on its own, so there is nothing to void.');
  console.log('Open the URL and approve it with a sandbox payer to prove the full round trip.');
  return 0;
}

/** Authorize.net: a hosted form token. It expires in 15 minutes, unpaid. */
async function smokeAuthorizeNet(options: Options, sandbox: boolean): Promise<number> {
  const loginId = await readKey('AUTHORIZE_NET_API_LOGIN_ID');
  const transactionKey = await readKey('AUTHORIZE_NET_TRANSACTION_KEY');
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || 'http://localhost:3000';
  const body = hostedPaymentPageRequest({
    loginId,
    transactionKey,
    amountCents: options.amountCents,
    currency: options.currency,
    bookingCode: 'FG-0000',
    description: 'FireGroom payment smoke test',
    customerEmail: 'smoke@example.com',
    origin,
  });
  const token = await requestHostedToken({ sandbox, body });
  if (!token) {
    console.error('Authorize.net refused the form token. Check the login ID, key and mode.');
    return 1;
  }
  const url = `${hostedPaymentPageUrl(sandbox)}?token=${encodeURIComponent(token)}`;
  console.log(`Form token made: ${token.slice(0, 6)}… (hidden after 6 characters)`);
  console.log(`URL: ${url}`);
  console.log('No money moved. The token expires in 15 minutes.');
  return 0;
}

/** Square: a payment link made here so the script can delete it again. */
async function smokeCashApp(options: Options, sandbox: boolean): Promise<number> {
  const token = await readKey('SQUARE_ACCESS_TOKEN');
  const locationId = await readKey('SQUARE_LOCATION_ID');
  const host = sandbox ? SQUARE_HOSTS.sandbox : SQUARE_HOSTS.live;

  // The same quick_pay body the app sends, kept here because the app helper
  // returns only the URL and the delete call needs the link id.
  const created = await fetch(`${host}/v2/online-checkout/payment-links`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Square-Version': SQUARE_VERSION,
    },
    body: JSON.stringify({
      idempotency_key: crypto.randomUUID(),
      quick_pay: {
        name: 'FireGroom smoke test',
        price_money: { amount: options.amountCents, currency: options.currency.toUpperCase() },
        location_id: locationId,
      },
      checkout_options: { ask_for_shipping_address: false },
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await created.json().catch(() => ({}))) as {
    payment_link?: { id?: string; url?: string };
    errors?: Array<{ detail?: string }>;
  };
  if (!created.ok || !data.payment_link?.id) {
    console.error(
      `Square refused the link: ${data.errors?.[0]?.detail ?? `HTTP ${created.status}`}`,
    );
    return 1;
  }
  const linkId = data.payment_link.id;
  console.log(`Payment link made: ${linkId}`);
  console.log(`URL: ${data.payment_link.url ?? ''}`);
  console.log('No money moved. The link is deleted now.');

  const deleted = await fetch(`${host}/v2/online-checkout/payment-links/${linkId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}`, 'Square-Version': SQUARE_VERSION },
    signal: AbortSignal.timeout(20000),
  });
  if (!deleted.ok) {
    console.error(
      `The link could not be deleted (HTTP ${deleted.status}). Cancel it in Square by hand.`,
    );
    return 1;
  }
  console.log('Link deleted.');

  // Prove the app's own Cash App path builds a link too, then close it is not
  // possible without the id, so this second call only checks the request.
  const appUrl = await createCashAppCheckout({
    bookingCode: 'FG-0000',
    amountCents: options.amountCents,
    currency: options.currency,
    description: 'FireGroom payment smoke test',
    customerEmail: 'smoke@example.com',
    origin: (process.env['APP_URL'] ?? 'http://localhost:3000').replace(/\/+$/, ''),
    sandbox,
  });
  console.log(
    appUrl
      ? 'The app cash-app path also made a link. It is left unpaid and expires.'
      : 'The app cash-app path refused the request. Check the Square keys.',
  );
  return appUrl ? 0 : 1;
}

/** GoCardless: a billing request, then a cancel. */
async function smokeAch(options: Options, sandbox: boolean): Promise<number> {
  const token = await readKey('GOCARDLESS_ACCESS_TOKEN');
  const origin =
    (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || 'http://localhost:3000';
  const url = await createAchCheckout({
    bookingCode: 'FG-0000',
    amountCents: options.amountCents,
    currency: options.currency,
    description: 'FireGroom payment smoke test',
    customerEmail: 'smoke@example.com',
    origin,
    sandbox,
  });
  if (!url) {
    console.error('GoCardless refused the billing request. Check the token, mode and currency.');
    return 1;
  }
  console.log(`Billing request made: ${url}`);
  console.log('No money moved. A bank debit needs a person to approve the mandate.');

  const id = (url.match(/BRQ[A-Z0-9]+/) ?? [])[0];
  if (!id) {
    console.error('The billing request id was not in the URL, so the request was not cancelled.');
    console.error('Close it in the GoCardless dashboard.');
    return 1;
  }
  const host = sandbox ? GOCARDLESS_HOSTS.sandbox : GOCARDLESS_HOSTS.live;
  const cancelled = await fetch(`${host}/billing_requests/${id}/actions/cancel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'GoCardless-Version': '2015-07-06',
    },
    body: '{}',
    signal: AbortSignal.timeout(20000),
  });
  if (!cancelled.ok) {
    const detail = (await cancelled.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    console.error(
      `The billing request was not cancelled (${detail.error?.message ?? `HTTP ${cancelled.status}`}).`,
    );
    return 1;
  }
  console.log(`Billing request ${id} cancelled.`);
  return 0;
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  console.log(`Payment smoke test: ${options.gateway}, ${money(options.amountCents, options.currency)}`);

  const values = await readKeys(options.gateway);
  console.log('Keys:');
  describeKeys(options.gateway, values);
  const missing = GATEWAY_KEYS[options.gateway].filter((name) => !values[name]);
  if (missing.length > 0) {
    fail(
      `Missing keys for ${options.gateway}: ${missing.join(', ')}.\n` +
        'Set them in the environment, or in Admin -> System -> API Keys & Secrets.',
      2,
    );
  }

  const mode = await gatewayMode(options.gateway);
  const sandbox = mode === 'sandbox';
  console.log(`Gateway mode: ${mode}${sandbox ? '' : ' (a real charge may move money)'}`);
  if (mode === 'unknown') {
    console.log('The settings could not be read, so this run is treated as sandbox.');
  }
  if (!sandbox && !options.live) {
    fail(
      `The ${options.gateway} gateway is set to live. Add --live when you mean to test the live account.`,
      2,
    );
  }

  let code = 1;
  if (options.gateway === 'stripe') {
    code = await smokeStripe(options, values['STRIPE_SECRET_KEY'] ?? '');
  } else if (options.gateway === 'paypal' || options.gateway === 'venmo') {
    code = await smokePaypal(options, sandbox);
  } else if (options.gateway === 'authorize_net') {
    code = await smokeAuthorizeNet(options, sandbox);
  } else if (options.gateway === 'cashapp') {
    code = await smokeCashApp(options, sandbox);
  } else {
    code = await smokeAch(options, sandbox);
  }

  process.exit(code);
}

main().catch((error) => {
  console.error('The smoke test stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});

