import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { bookings, notificationLogs, siteSettings } from '../../db/schema.ts';
import type { PaymentConfig, PaymentGatewayId } from '../types.ts';
import { captureStripePayment, cancelStripeHold } from './stripe.ts';
import { capturePaypalAuthorization, voidPaypalAuthorization } from './paypal.ts';
import {
  captureAuthorizeNetTransaction,
  voidAuthorizeNetTransaction,
} from './authorize-net.ts';
import { settlePayment } from './shared.ts';

// The rules live in a file with no database code, so the admin panel can read
// them too. This module adds the provider calls.
export {
  DEFAULT_NO_SHOW_CONFIG,
  isLateCancel,
  noShowFeeCents,
  readNoShowConfig,
} from './no-show-rules.ts';
export type { NoShowAction, NoShowDecision } from './no-show-rules.ts';

function clampCents(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Takes a fee from the money the card holds, and releases the rest.
 *
 * A partial capture is allowed by Stripe, PayPal and Authorize.net. The small
 * release call after it is best effort: the provider may already have let the
 * rest go, and that is fine.
 */
export async function captureNoShowFee(params: {
  bookingCode: string;
  amountCents: number;
}): Promise<{ ok: boolean; amountCents: number; reference?: string; error?: string }> {
  const [booking] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.bookingCode, params.bookingCode))
    .limit(1);

  if (!booking) return { ok: false, amountCents: 0, error: 'That booking does not exist.' };
  if (booking.paymentStatus !== 'authorized') {
    return {
      ok: false,
      amountCents: 0,
      error: 'This booking has no card hold to charge.',
    };
  }

  const [settingsRow] = await db.select().from(siteSettings).limit(1);
  const paymentConfig = settingsRow?.paymentConfig as PaymentConfig | undefined;
  const gateway = booking.paymentGateway as PaymentGatewayId;
  const sandbox = paymentConfig?.gateways?.[gateway]?.mode === 'sandbox';
  const currency = settingsRow?.currency ?? 'USD';

  const amountCents = clampCents(
    params.amountCents,
    1,
    Math.max(1, booking.amountAuthorizedCents || booking.totalCents),
  );

  let result: { ok: boolean; reference?: string; error?: string };

  switch (gateway) {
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
        error: 'This payment method cannot hold money. Collect the fee in person.',
      };
  }

  if (!result.ok) {
    return { ok: false, amountCents: 0, error: result.error ?? 'The fee charge failed.' };
  }

  await settlePayment({
    code: booking.bookingCode,
    amountCents: booking.amountPaidCents + amountCents,
    reference: result.reference ?? booking.paymentReference,
    force: true,
  });

  // Let the money the studio did not take go back to the client.
  try {
    if (gateway === 'stripe') {
      await cancelStripeHold({ reference: booking.paymentReference });
    } else if (gateway === 'paypal' || gateway === 'venmo') {
      await voidPaypalAuthorization({
        authorizationId: booking.paymentReference,
        sandbox,
      });
    } else {
      await voidAuthorizeNetTransaction({
        sandbox,
        transactionId: booking.paymentReference,
      });
    }
  } catch {
    // The provider already released the rest when it captured the fee.
  }

  await db.insert(notificationLogs).values({
    bookingId: booking.id,
    channel: 'payment',
    type: 'no_show_fee',
    recipient: booking.bookingCode,
    subjectOrPreview: `No-show fee charged from the card hold: ${(amountCents / 100).toFixed(2)}.`,
    status: 'sent',
  });

  return { ok: true, amountCents, reference: result.reference };
}
