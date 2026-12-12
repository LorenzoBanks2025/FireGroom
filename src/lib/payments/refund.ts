import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { bookings, siteSettings } from '../../db/schema.ts';
import type { PaymentConfig, PaymentGatewayId } from '../types.ts';
import { cancelStripeHold, refundStripePayment } from './stripe.ts';
import { refundPaypalCapture, voidPaypalAuthorization } from './paypal.ts';
import { voidAuthorizeNetTransaction } from './authorize-net.ts';
import { refundSquarePayment } from './cashapp.ts';
import { cancelGoCardlessPayment, refundGoCardlessPayment } from './ach.ts';
import { recordRefund } from './shared.ts';
import { db as database } from '../../db/index.ts';
import { notificationLogs } from '../../db/schema.ts';

export interface RefundResult {
  ok: boolean;
  /** Money sent back now, in cents. */
  amountCents: number;
  /** Provider id of the refund or void. */
  reference?: string;
  /** New booking payment status. */
  status?: string;
  /** Plain message for the admin when the provider refuses. */
  error?: string;
}

/** States that may still be refunded. A hold is released instead. */
const REFUNDABLE = new Set([
  'paid',
  'deposit_paid',
  'partially_refunded',
  'disputed',
  'authorized',
]);

/**
 * Sends money back through the gateway that took it. The provider id saved on
 * the booking is the key: a booking without it cannot be refunded here.
 */
export async function refundBookingPayment(params: {
  bookingCode: string;
  /** Defaults to everything still held. */
  amountCents?: number;
}): Promise<RefundResult> {
  const [booking] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.bookingCode, params.bookingCode))
    .limit(1);

  if (!booking) {
    return { ok: false, amountCents: 0, error: 'That booking does not exist.' };
  }
  if (!REFUNDABLE.has(booking.paymentStatus)) {
    return {
      ok: false,
      amountCents: 0,
      error: 'This booking has no money to refund.',
    };
  }
  if (booking.paymentGateway === 'pay_at_studio') {
    return {
      ok: false,
      amountCents: 0,
      error: 'This visit was paid at the studio. Refund it in person.',
    };
  }

  const [settingsRow] = await db.select().from(siteSettings).limit(1);
  const paymentConfig = settingsRow?.paymentConfig as PaymentConfig | undefined;
  const gatewaySetting = paymentConfig?.gateways?.[booking.paymentGateway as PaymentGatewayId];
  const sandbox = gatewaySetting?.mode === 'sandbox';
  const currency = settingsRow?.currency ?? 'USD';

  const isHold = booking.paymentStatus === 'authorized';
  const held = isHold
    ? Math.max(0, booking.amountAuthorizedCents)
    : Math.max(0, booking.amountPaidCents - booking.refundedCents);
  if (held <= 0) {
    return { ok: false, amountCents: 0, error: 'This booking has already been refunded.' };
  }

  if (isHold) {
    // No money was taken, so the hold is released instead of refunded.
    let released: { ok: boolean; reference?: string; error?: string };
    if (booking.paymentGateway === 'stripe') {
      released = await cancelStripeHold({ reference: booking.paymentReference });
    } else if (booking.paymentGateway === 'paypal' || booking.paymentGateway === 'venmo') {
      released = await voidPaypalAuthorization({
        authorizationId: booking.paymentReference,
        sandbox,
      });
    } else if (booking.paymentGateway === 'authorize_net') {
      released = await voidAuthorizeNetTransaction({
        sandbox,
        transactionId: booking.paymentReference,
      });
    } else {
      return {
        ok: false,
        amountCents: 0,
        error: 'This payment method cannot hold money. There is nothing to release.',
      };
    }

    if (!released.ok) {
      return {
        ok: false,
        amountCents: 0,
        error: released.error ?? 'The hold could not be released.',
      };
    }

    await database
      .update(bookings)
      .set({
        paymentStatus: 'refunded',
        amountAuthorizedCents: 0,
        authorizedAt: null,
        refundedAt: new Date(),
        refundReference: (released.reference ?? 'void').slice(0, 200),
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));
    await database.insert(notificationLogs).values({
      bookingId: booking.id,
      channel: 'payment',
      type: 'payment_status',
      recipient: booking.bookingCode,
      subjectOrPreview: 'The card hold was released. No money was taken.',
      status: 'sent',
    });
    return { ok: true, amountCents: 0, reference: released.reference, status: 'refunded' };
  }

  const requested = Number.isFinite(params.amountCents) ? Number(params.amountCents) : held;
  const amountCents = Math.min(held, Math.max(0, Math.round(requested)));
  if (amountCents <= 0) {
    return { ok: false, amountCents: 0, error: 'Enter an amount of at least one cent.' };
  }

  const reference = booking.paymentReference;

  let result: { ok: boolean; reference?: string; error?: string };

  switch (booking.paymentGateway) {
    case 'stripe':
      result = await refundStripePayment({ reference, amountCents });
      break;
    case 'paypal':
    case 'venmo':
      result = await refundPaypalCapture({
        captureId: reference,
        amountCents,
        currency,
        sandbox,
      });
      break;
    case 'authorize_net':
      // Authorize.net can only void an unsettled charge without card digits.
      result = await voidAuthorizeNetTransaction({
        sandbox,
        transactionId: reference,
      });
      break;
    case 'cashapp':
      result = await refundSquarePayment({
        paymentId: reference,
        amountCents,
        currency,
        sandbox,
      });
      break;
    case 'ach': {
      // A debit that has not reached the bank is cancelled, not refunded.
      const cancelled = await cancelGoCardlessPayment({ paymentId: reference, sandbox });
      result = cancelled.ok
        ? cancelled
        : await refundGoCardlessPayment({
            paymentId: reference,
            amountCents,
            totalCents: booking.amountPaidCents,
            sandbox,
          });
      break;
    }
    default:
      return { ok: false, amountCents: 0, error: 'Unknown payment method.' };
  }

  if (!result.ok) {
    return {
      ok: false,
      amountCents: 0,
      error: result.error ?? 'The provider refused the refund.',
    };
  }

  const recorded = await recordRefund({
    code: booking.bookingCode,
    amountCents,
    reference: result.reference ?? 'refund',
  });

  return {
    ok: true,
    amountCents,
    reference: result.reference,
    status: recorded.status,
  };
}

/** True when a studio can press Refund for this booking. */
export function canRefund(paymentStatus: string, gateway: string): boolean {
  return REFUNDABLE.has(paymentStatus) && gateway !== 'pay_at_studio';
}
