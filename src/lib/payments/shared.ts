import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  bookings,
  clients,
  notificationLogs,
  paymentEvents,
  siteSettings,
} from '../../db/schema.ts';
import { sendPaymentReceiptEmail } from '../notifications/email.ts';

/**
 * Shared pieces for the hosted payment gateways. Every provider redirects the
 * client to its own page, and the app confirms the payment on return or by
 * webhook. No card or bank number ever reaches this server.
 */
export interface GatewayCheckoutRequest {
  bookingCode: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail: string;
  origin: string;
  sandbox: boolean;
  /** True when the studio only wants to hold the money until pickup. */
  authorizeOnly?: boolean;
}

export interface GatewayBookingRow {
  id: number;
  bookingCode: string;
  paymentStatus: string;
  totalCents: number;
  amountPaidCents: number;
  amountAuthorizedCents: number;
  paymentReference: string;
  paymentGateway: string;
}

/** Payment states, in the order a visit can pass through them. */
export type PaymentStatus =
  | 'pending'
  | 'authorized'
  | 'deposit_paid'
  | 'paid'
  | 'disputed'
  | 'partially_refunded'
  | 'refunded';

/** Which states a booking may move to from each state. */
const NEXT_STATES: Record<string, PaymentStatus[]> = {
  pending: ['authorized', 'deposit_paid', 'paid', 'disputed'],
  // A hold becomes a charge or goes back with a void.
  authorized: ['paid', 'disputed', 'refunded'],
  deposit_paid: ['paid', 'disputed', 'partially_refunded', 'refunded'],
  paid: ['disputed', 'partially_refunded', 'refunded'],
  disputed: ['paid', 'partially_refunded', 'refunded'],
  partially_refunded: ['refunded', 'disputed'],
  // A full refund is the end. A late webhook cannot undo it.
  refunded: [],
};

export function canMovePayment(from: string, to: string): boolean {
  if (from === to) return true;
  return (NEXT_STATES[from] ?? []).includes(to as PaymentStatus);
}

export async function findBookingByCode(code: string): Promise<GatewayBookingRow | null> {
  const rows = await db
    .select({
      id: bookings.id,
      bookingCode: bookings.bookingCode,
      paymentStatus: bookings.paymentStatus,
      totalCents: bookings.totalCents,
      amountPaidCents: bookings.amountPaidCents,
      amountAuthorizedCents: bookings.amountAuthorizedCents,
      paymentReference: bookings.paymentReference,
      paymentGateway: bookings.paymentGateway,
    })
    .from(bookings)
    .where(eq(bookings.bookingCode, code))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Records a hold on the card. No money moves now: the studio charges the hold
 * with captureBookingPayment when the dog is picked up.
 */
export async function authorizePaymentByCode(params: {
  code: string;
  amountCents: number;
  reference: string;
  force?: boolean;
}): Promise<boolean> {
  const booking = await findBookingByCode(params.code);
  if (!booking) return false;
  if (booking.paymentStatus === 'authorized') return true;
  if (!params.force && !canMovePayment(booking.paymentStatus, 'authorized')) return false;

  const amount = Math.max(0, Math.min(Math.round(params.amountCents), booking.totalCents));
  await db
    .update(bookings)
    .set({
      paymentStatus: 'authorized',
      amountAuthorizedCents: amount,
      authorizedAt: new Date(),
      paymentReference: params.reference.slice(0, 200),
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  await logPaymentMove(
    params.code,
    'authorized',
    `Money held: ${(amount / 100).toFixed(2)}. The studio charges it at pickup.`,
  );
  return true;
}

async function logPaymentMove(code: string, status: string, preview: string) {
  const booking = await findBookingByCode(code);
  if (!booking) return;
  await db.insert(notificationLogs).values({
    bookingId: booking.id,
    channel: 'payment',
    type: 'payment_status',
    recipient: code,
    subjectOrPreview: preview,
    status: 'sent',
  });
  void status;
}

/**
 * Moves one booking to a payment status, for example 'paid'.
 * A move that would go backwards is refused unless force is set by an admin.
 */
export async function setPaymentStatusByCode(
  code: string,
  status: string,
  options: { force?: boolean } = {},
): Promise<boolean> {
  const booking = await findBookingByCode(code);
  if (!booking) return false;
  if (booking.paymentStatus === status) return true;
  if (!options.force && !canMovePayment(booking.paymentStatus, status)) return false;

  await db
    .update(bookings)
    .set({ paymentStatus: status, updatedAt: new Date() })
    .where(eq(bookings.id, booking.id));

  await logPaymentMove(code, status, `Payment status set to ${status}.`);
  return true;
}

/**
 * Settles a provider payment. The amount decides the state: less than the
 * booking total is a deposit, the rest is a full payment. A late event cannot
 * move a refunded booking back to paid.
 */
export async function settlePayment(params: {
  code: string;
  amountCents: number;
  reference?: string;
  force?: boolean;
}): Promise<{ ok: boolean; status?: PaymentStatus }> {
  const booking = await findBookingByCode(params.code);
  if (!booking) return { ok: false };

  const paid = Math.max(0, Math.round(params.amountCents));
  // The provider may report a value in minor units of a zero-decimal currency,
  // so never trust a value far above the total.
  const amount = Math.min(paid, booking.totalCents);
  const status: PaymentStatus = amount >= booking.totalCents ? 'paid' : 'deposit_paid';

  if (!params.force && !canMovePayment(booking.paymentStatus, status)) {
    return { ok: false, status: booking.paymentStatus as PaymentStatus };
  }

  await db
    .update(bookings)
    .set({
      paymentStatus: status,
      amountPaidCents: Math.max(booking.amountPaidCents, amount),
      // A captured hold takes the money, so the hold is gone.
      amountAuthorizedCents: 0,
      authorizedAt: null,
      paymentReference: params.reference?.slice(0, 200) ?? booking.paymentReference,
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  await logPaymentMove(
    params.code,
    status,
    status === 'paid' ? 'Payment received in full.' : 'Deposit received.',
  );
  void sendReceipt(params.code, amount);
  return { ok: true, status };
}

/** The booking that a provider payment id belongs to, if any. */
export async function findBookingCodeByReference(reference: string): Promise<string | null> {
  if (!reference) return null;
  const rows = await db
    .select({ bookingCode: bookings.bookingCode })
    .from(bookings)
    .where(eq(bookings.paymentReference, reference))
    .limit(1);
  return rows[0]?.bookingCode ?? null;
}

/**
 * Emails one receipt to the client and one to the studio. A mail failure never
 * blocks the payment record, so the promise is not awaited by the caller.
 */
async function sendReceipt(code: string, amountCents: number): Promise<void> {
  try {
    const rows = await db
      .select({
        booking: bookings,
        client: clients,
      })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(eq(bookings.bookingCode, code))
      .limit(1);
    const row = rows[0];
    if (!row) return;
    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const items = (row.booking.items ?? []) as Array<{ dogName?: string }>;
    await sendPaymentReceiptEmail({
      code: row.booking.bookingCode,
      dogNames: items.map((item) => item.dogName ?? 'Dog').join(' & '),
      date: row.booking.appointmentDate,
      time: row.booking.appointmentTime,
      amountCents,
      totalCents: row.booking.totalCents,
      gateway: row.booking.paymentGateway,
      clientEmail: row.client.email,
      studioEmail: settingsRow?.email ?? '',
      studioName: settingsRow?.businessName ?? 'FireGroom',
    });
  } catch (error) {
    console.error('Receipt email failed:', error);
  }
}

/** Saves the provider payment id so a refund can find it later. */
export async function setPaymentReferenceByCode(code: string, reference: string) {
  if (!reference) return;
  await db
    .update(bookings)
    .set({ paymentReference: reference.slice(0, 200), updatedAt: new Date() })
    .where(eq(bookings.bookingCode, code));
}

/**
 * Records a provider event once. A resend returns false, so one payment never
 * writes twice.
 */
export async function recordPaymentEvent(params: {
  provider: string;
  eventId: string;
  type?: string;
  bookingCode?: string;
  status?: string;
  amountCents?: number;
}): Promise<boolean> {
  if (!params.eventId) return true;
  try {
    await db.insert(paymentEvents).values({
      provider: params.provider,
      eventId: params.eventId.slice(0, 200),
      type: params.type?.slice(0, 120) ?? '',
      bookingCode: params.bookingCode?.slice(0, 40) ?? '',
      status: params.status?.slice(0, 40) ?? '',
      amountCents: Math.max(0, Math.round(params.amountCents ?? 0)),
    });
    return true;
  } catch {
    // The unique key rejected the row, so this event was already handled.
    return false;
  }
}

/** Adds a refund to a booking and moves the state to match the money back. */
export async function recordRefund(params: {
  code: string;
  amountCents: number;
  reference: string;
}): Promise<{ ok: boolean; status?: PaymentStatus }> {
  const booking = await findBookingByCode(params.code);
  if (!booking) return { ok: false };

  const refunded = Math.max(0, Math.round(params.amountCents));
  const rows = await db
    .select({ refundedCents: bookings.refundedCents, totalCents: bookings.totalCents })
    .from(bookings)
    .where(eq(bookings.id, booking.id))
    .limit(1);
  const already = rows[0]?.refundedCents ?? 0;
  const nextRefunded = Math.min(booking.totalCents, already + refunded);
  const status: PaymentStatus =
    nextRefunded >= booking.totalCents ? 'refunded' : 'partially_refunded';

  await db
    .update(bookings)
    .set({
      refundedCents: nextRefunded,
      refundReference: params.reference.slice(0, 200),
      refundedAt: new Date(),
      paymentStatus: status,
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  await logPaymentMove(
    params.code,
    status,
    `Refund of ${(refunded / 100).toFixed(2)} recorded.`,
  );
  return { ok: true, status };
}

/** Marks a provider dispute so the studio sees it at once. */
export async function markDisputed(code: string, reference: string): Promise<boolean> {
  const booking = await findBookingByCode(code);
  if (!booking) return false;
  if (!canMovePayment(booking.paymentStatus, 'disputed')) return false;
  await db
    .update(bookings)
    .set({ paymentStatus: 'disputed', paymentReference: reference.slice(0, 200), updatedAt: new Date() })
    .where(eq(bookings.id, booking.id));
  await logPaymentMove(code, 'disputed', 'The provider reported a dispute.');
  return true;
}

/** The currency the studio charges in. */
export async function studioCurrency(): Promise<string> {
  const [row] = await db
    .select({ currency: siteSettings.currency })
    .from(siteSettings)
    .limit(1);
  return row?.currency ?? 'USD';
}

/** A private, random key for the client self-service link. */
export function newManageToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

/** Where the client lands after the provider finishes. */
export function bookingReturnUrl(
  origin: string,
  code: string,
  state: 'paid' | 'pending' | 'failed',
): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}/booking?code=${encodeURIComponent(code)}&payment=${state}`;
}

/** A small page we can show when a provider posts back to us. */
export function simplePage(title: string, message: string, href: string): Response {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a}main{max-width:26rem;padding:2rem;text-align:center}a{display:inline-block;margin-top:1rem;padding:.65rem 1.25rem;background:#0f172a;color:#fff;border-radius:.5rem;text-decoration:none;font-weight:600}</style></head><body><main><h1>${title}</h1><p>${message}</p><a href="${href}">Back to the booking</a></main></body></html>`;

  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** Compares two hex signatures without leaking time. */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  if (left.length !== right.length || left.length === 0) return false;
  return crypto.timingSafeEqual(left, right);
}
