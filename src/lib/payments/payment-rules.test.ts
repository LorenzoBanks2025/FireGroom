import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  canMovePayment,
  newManageToken,
} from './shared.ts';
import { buildChargePlan, supportsAuthorize } from './plan.ts';
import { verifyStripeSignature } from './stripe.ts';
import {
  parseAuthorizeNetEvent,
  verifyWebhookSignature as verifyAuthorizeNetSignature,
} from './authorize-net.ts';
import {
  parseSquareEvent,
  verifySquareSignature,
} from './cashapp.ts';
import {
  bookingCodeFromPayment,
  verifyWebhookSignature as verifyGoCardlessSignature,
} from './ach.ts';

test('a payment status only moves forward', () => {
  assert.equal(canMovePayment('pending', 'paid'), true);
  assert.equal(canMovePayment('pending', 'deposit_paid'), true);
  assert.equal(canMovePayment('paid', 'disputed'), true);
  assert.equal(canMovePayment('paid', 'refunded'), true);
  assert.equal(canMovePayment('refunded', 'paid'), false);
  assert.equal(canMovePayment('refunded', 'disputed'), false);
  assert.equal(canMovePayment('paid', 'paid'), true);
  assert.equal(canMovePayment('unknown', 'paid'), false);
});

test('a manage token is 48 random hex characters', () => {
  const first = newManageToken();
  const second = newManageToken();
  assert.match(first, /^[0-9a-f]{48}$/);
  assert.notEqual(first, second);
});

test('a Stripe signature must match the body and the secret', () => {
  const secret = 'whsec_test';
  const payload = '{"id":"evt_1"}';
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = (body: string, key: string) =>
    crypto.createHmac('sha256', key).update(`${timestamp}.${body}`).digest('hex');

  const good = `t=${timestamp},v1=${sign(payload, secret)}`;
  assert.equal(verifyStripeSignature(payload, good, secret), true);
  assert.equal(verifyStripeSignature(payload, good, 'whsec_other'), false);
  assert.equal(verifyStripeSignature(`${payload} `, good, secret), false);
  assert.equal(verifyStripeSignature(payload, null, secret), false);
});

test('an Authorize.net signature is a SHA-512 digest of the body', () => {
  const key = 'anet-signature-key';
  const body = '{"eventType":"net.authorize.payment.authcapture.created"}';
  const digest = crypto.createHmac('sha512', key).update(body).digest('hex');

  assert.equal(verifyAuthorizeNetSignature(body, `sha512=${digest}`, key), true);
  assert.equal(verifyAuthorizeNetSignature(body, `sha512=${digest}`, 'wrong'), false);
  assert.equal(verifyAuthorizeNetSignature(body, null, key), false);
});

test('a Square signature covers the notification URL and the body', () => {
  const key = 'square-signature-key';
  const url = 'https://studio.example/api/webhooks/square';
  const body = '{"type":"payment.updated"}';
  const digest = crypto
    .createHmac('sha256', key)
    .update(url + body)
    .digest('base64');

  assert.equal(verifySquareSignature(body, digest, key, url), true);
  assert.equal(verifySquareSignature(body, digest, 'wrong', url), false);
  assert.equal(verifySquareSignature(body, null, key, url), false);
});

test('a GoCardless signature is a SHA-256 hex digest of the body', () => {
  const secret = 'whsec_gocardless';
  const body = '{"events":[]}';
  const digest = crypto.createHmac('sha256', secret).update(body).digest('hex');

  assert.equal(verifyGoCardlessSignature(body, digest, secret), true);
  assert.equal(verifyGoCardlessSignature(body, digest, 'wrong'), false);
  assert.equal(verifyGoCardlessSignature(body, null, secret), false);
});

test('the booking code comes from the GoCardless metadata first', () => {
  assert.equal(
    bookingCodeFromPayment({ metadata: { booking_code: 'FG-1042' }, description: 'FG-9999' }),
    'FG-1042',
  );
  assert.equal(
    bookingCodeFromPayment({ metadata: null, description: 'FireGroom FG-7042 bath' }),
    'FG-7042',
  );
  assert.equal(bookingCodeFromPayment({ metadata: null, description: 'nothing here' }), null);
});

test('a Square payment event gives the code and the amount', () => {
  const paid = JSON.stringify({
    type: 'payment.updated',
    event_id: 'sq_1',
    data: {
      object: {
        payment: {
          id: 'pay_1',
          status: 'COMPLETED',
          note: 'FG-1042 Signature test',
          amount_money: { amount: 6500, currency: 'USD' },
        },
      },
    },
  });
  const event = parseSquareEvent(paid);
  assert.equal(event?.code, 'FG-1042');
  assert.equal(event?.amountCents, 6500);
  assert.equal(event?.paymentId, 'pay_1');
  assert.equal(event?.disputed, false);

  const dispute = parseSquareEvent(
    JSON.stringify({
      type: 'dispute.created',
      event_id: 'sq_2',
      data: { object: { dispute: { payment_id: 'pay_1', amount_money: { amount: 2000 } } } },
    }),
  );
  assert.equal(dispute?.disputed, true);
  assert.equal(dispute?.amountCents, 2000);

  assert.equal(
    parseSquareEvent(JSON.stringify({ type: 'customer.created', data: { object: {} } })),
    null,
  );
});

test('an Authorize.net approval gives the code and the amount', () => {
  const approved = JSON.stringify({
    eventType: 'net.authorize.payment.authcapture.created',
    notificationId: 'anet_1',
    payload: {
      id: '12000123456',
      responseCode: '1',
      settleAmount: 65,
      invoiceNumber: 'FG-1042',
    },
  });
  const event = parseAuthorizeNetEvent(approved);
  assert.equal(event?.code, 'FG-1042');
  assert.equal(event?.amountCents, 6500);
  assert.equal(event?.transactionId, '12000123456');

  const declined = JSON.stringify({
    eventType: 'net.authorize.payment.authcapture.created',
    payload: { id: '12000123457', responseCode: '2', authAmount: 65 },
  });
  assert.equal(parseAuthorizeNetEvent(declined), null);
});

test('only the card gateways can hold money for pickup', () => {
  assert.equal(supportsAuthorize('stripe'), true);
  assert.equal(supportsAuthorize('paypal'), true);
  assert.equal(supportsAuthorize('venmo'), true);
  assert.equal(supportsAuthorize('authorize_net'), true);
  assert.equal(supportsAuthorize('cashapp'), false);
  assert.equal(supportsAuthorize('ach'), false);
  assert.equal(supportsAuthorize('pay_at_studio'), false);
});

test('the money rule follows the studio timing', () => {
  const base = {
    gateway: 'stripe',
    depositPercent: 50,
    totalCents: 8000,
    currency: 'USD',
  };

  const atStudio = buildChargePlan({ ...base, gateway: 'pay_at_studio', timing: 'pay_now' });
  assert.equal(atStudio.mode, 'none');
  assert.equal(atStudio.amountCents, 0);

  const pickup = buildChargePlan({ ...base, timing: 'pay_at_pickup' });
  assert.equal(pickup.mode, 'none');
  assert.equal(pickup.amountCents, 0);
  assert.match(pickup.note, /80\.00/);

  const hold = buildChargePlan({ ...base, timing: 'authorize' });
  assert.equal(hold.mode, 'authorize');
  assert.equal(hold.amountCents, 8000);
  assert.equal(hold.holdsFunds, true);

  const cashHold = buildChargePlan({ ...base, gateway: 'cashapp', timing: 'authorize' });
  assert.equal(cashHold.mode, 'none');
  assert.equal(cashHold.amountCents, 0);
  assert.equal(cashHold.holdsFunds, false);

  const achHold = buildChargePlan({ ...base, gateway: 'ach', timing: 'authorize' });
  assert.equal(achHold.mode, 'none');
  assert.equal(achHold.holdsFunds, false);

  const half = buildChargePlan({ ...base, timing: 'pay_now' });
  assert.equal(half.mode, 'deposit');
  assert.equal(half.amountCents, 4000);
  assert.match(half.note, /50%/);

  const none = buildChargePlan({ ...base, depositPercent: 0, timing: 'pay_now' });
  assert.equal(none.mode, 'full');
  assert.equal(none.amountCents, 8000);

  const whole = buildChargePlan({ ...base, depositPercent: 100, timing: 'pay_now' });
  assert.equal(whole.mode, 'full');
  assert.equal(whole.amountCents, 8000);

  const tooMuch = buildChargePlan({ ...base, depositPercent: 150, timing: 'pay_now' });
  assert.equal(tooMuch.depositPercent, 100);
  assert.equal(tooMuch.mode, 'full');
  assert.equal(tooMuch.amountCents, 8000);
});
