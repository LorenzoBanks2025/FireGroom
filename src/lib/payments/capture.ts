import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { bookings, siteSettings } from '../../db/schema.ts';
import type { PaymentConfig, PaymentGatewayId } from '../types.ts';
import { captureStripePayment } from './stripe.ts';
import { capturePaypalAuthorization } from './paypal.ts';
import { captureAuthorizeNetTransaction } from './authorize-net.ts';
import { settlePayment } from './shared.ts';

export interface CaptureResult {
  ok: boolean;
  amountCents: number;
  reference?: string;
  error?: string;
}

/**
 * Takes the money that is held on a booking. Only the three card gateways can
 * hold: Stripe, PayPal and Authorize.net. The amount is the hold, or the rest
 * of the visit when a deposit was already paid.
 */
export async function captureBookingPayment(bookingCode: string): Promise<CaptureResult> {
  const [booking] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.bookingCode, bookingCode))
    .limit(1);

  if (!booking) return { ok: false, amountCents: 0, error: 'That booking does not exist.' };
  if (booking.paymentStatus !== 'authorized') {
    return {
      ok: false,
      amountCents: 0,
      error: 'This booking has no hold to charge. Use Refund or mark it paid by hand.',
    };
  }

  const [settingsRow] = await db.select().from(siteSettings).limit(1);
  const paymentConfig = settingsRow?.paymentConfig as PaymentConfig | undefined;
  const gatewaySetting =
    paymentConfig?.gateways?.[booking.paymentGateway as PaymentGatewayId];
  const sandbox = gatewaySetting?.mode === 'sandbox';
  const currency = settingsRow?.currency ?? 'USD';

  const held = Math.max(0, booking.amountAuthorizedCents);
  // Credit spent on the visit already pays part of it, so the charge stops there.
  const owed = Math.max(0, booking.totalCents - booking.creditAppliedCents);
  const amountCents = Math.max(1, Math.min(held || owed, owed));

  let result: { ok: boolean; reference?: string; error?: string };

  switch (booking.paymentGateway) {
    case 'stripe':
      result = await captureStripePayment({
        reference: booking.paymentReference,
        amountCents,
      });
      break;
    case 'paypal':
    case 'venmo':
      result = await capturePaypalAuthorization({
        authorizationId: booking.paymentReference,
        amountCents,
        currency,
        sandbox,
      });
      break;
    case 'authorize_net':
      result = await captureAuthorizeNetTransaction({
        sandbox,
        transactionId: booking.paymentReference,
        amountCents,
      });
      break;
    default:
      return {
        ok: false,
        amountCents: 0,
        error: 'This payment method cannot hold money. Send a payment link instead.',
      };
  }

  if (!result.ok) {
    return { ok: false, amountCents: 0, error: result.error ?? 'The charge did not go through.' };
  }

  await settlePayment({
    code: booking.bookingCode,
    amountCents: booking.amountPaidCents + amountCents,
    reference: result.reference ?? booking.paymentReference,
    force: true,
  });

  return { ok: true, amountCents, reference: result.reference };
}
