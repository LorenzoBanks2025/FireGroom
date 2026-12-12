/**
 * Real transactional email through Resend.
 * Without RESEND_API_KEY the call returns 'skipped' instead of pretending to send.
 */
export interface EmailResult {
  status: 'sent' | 'skipped' | 'failed';
  id?: string;
  error?: string;
}

import { getSecret } from '../secrets.ts';
import { db } from '../../db/index.ts';
import { siteSettings } from '../../db/schema.ts';
import { formatTaxRate, normalizeTaxConfig, taxFromGross } from '../tax.ts';
import type { MessagingConfig } from '../types.ts';

export interface BookingChangeEmail {
  /** Booking code, for example FG-1042. */
  code: string;
  dogNames: string;
  date: string;
  time: string;
  /** Plain sentence about money, for example a refund answer. */
  moneyNote: string;
  /** Client email, when the studio should also get a copy. */
  clientEmail?: string;
  studioEmail?: string;
  studioName?: string;
  /** What the client wrote when they cancelled. */
  reason?: string;
}

function changeBody(headline: string, booking: BookingChangeEmail): string {
  const lines = [
    headline,
    '',
    `Booking: ${booking.code}`,
    `Dogs: ${booking.dogNames}`,
    `When: ${booking.date} at ${booking.time}`,
  ];
  if (booking.reason) lines.push(`Reason: ${booking.reason}`);
  lines.push('', booking.moneyNote);
  if (booking.studioName) lines.push('', booking.studioName);
  return lines.join('\n');
}

/** Tells the client and the studio that a visit was cancelled. */
export async function sendBookingCancelledEmails(booking: BookingChangeEmail): Promise<{
  client: EmailResult;
  studio: EmailResult | null;
}> {
  const subject = booking.studioName
    ? `${booking.studioName}: booking ${booking.code} is cancelled`
    : `Booking ${booking.code} is cancelled`;
  const text = changeBody(`Booking ${booking.code} is cancelled.`, booking);
  const client = booking.clientEmail
    ? await sendEmail({ to: booking.clientEmail, subject, text, fromName: booking.studioName })
    : { status: 'skipped' as const, error: 'No client email address.' };
  const studio = booking.studioEmail
    ? await sendEmail({
        to: booking.studioEmail,
        subject: `Cancelled: ${booking.code} (${booking.date} ${booking.time})`,
        text,
        fromName: booking.studioName,
      })
    : null;
  return { client, studio };
}

/** Tells the client and the studio that a visit moved. */
export async function sendBookingMovedEmails(
  booking: BookingChangeEmail & { previousDate: string; previousTime: string },
): Promise<{ client: EmailResult; studio: EmailResult | null }> {
  const subject = booking.studioName
    ? `${booking.studioName}: booking ${booking.code} moved`
    : `Booking ${booking.code} moved`;
  const text = [
    changeBody(`Booking ${booking.code} moved.`, booking),
    '',
    `Previous time: ${booking.previousDate} at ${booking.previousTime}`,
    'Your payment stays with the booking.',
  ].join('\n');
  const client = booking.clientEmail
    ? await sendEmail({ to: booking.clientEmail, subject, text, fromName: booking.studioName })
    : { status: 'skipped' as const, error: 'No client email address.' };
  const studio = booking.studioEmail
    ? await sendEmail({
        to: booking.studioEmail,
        subject: `Moved: ${booking.code} to ${booking.date} ${booking.time}`,
        text,
        fromName: booking.studioName,
      })
    : null;
  return { client, studio };
}

/** A short receipt for money received. Goes to the client and the studio. */
export async function sendPaymentReceiptEmail(params: {
  code: string;
  dogNames: string;
  date: string;
  time: string;
  amountCents: number;
  totalCents: number;
  gateway: string;
  clientEmail?: string;
  studioEmail?: string;
  studioName?: string;
}): Promise<{ client: EmailResult; studio: EmailResult | null }> {
  const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const part = params.amountCents < params.totalCents;
  // The tax setting can change after a visit, so the receipt shows the tax
  // inside the booking total as it stands now.
  const tax = await receiptTaxLine(params.totalCents);
  const text = [
    `Thank you. We received ${money(params.amountCents)} for booking ${params.code}.`,
    '',
    `Dogs: ${params.dogNames}`,
    `When: ${params.date} at ${params.time}`,
    `Paid now: ${money(params.amountCents)} (${params.gateway})`,
    ...(tax
      ? [
          `Subtotal: ${money(params.totalCents - tax.cents)}`,
          `${tax.label} (${tax.rate}): ${money(tax.cents)}`,
          `Visit total: ${money(params.totalCents)}`,
          ...(tax.number ? [`Tax number: ${tax.number}`] : []),
        ]
      : []),
    part
      ? `Deposit. The rest, ${money(params.totalCents - params.amountCents)}, is due at the visit.`
      : tax
        ? 'Paid in full.'
        : `Visit total: ${money(params.totalCents)}. Paid in full.`,
    '',
    'Keep this email as your receipt.',
  ];
  if (params.studioName) text.push('', params.studioName);
  const body = text.join('\n');

  const subject = `Receipt for booking ${params.code}`;
  const client = params.clientEmail
    ? await sendEmail({
        to: params.clientEmail,
        subject,
        text: body,
        fromName: params.studioName,
      })
    : { status: 'skipped' as const, error: 'No client email address.' };
  const studio = params.studioEmail
    ? await sendEmail({
        to: params.studioEmail,
        subject: `Payment received: ${params.code} ${money(params.amountCents)}`,
        text: body,
        fromName: params.studioName,
      })
    : null;
  return { client, studio };
}

/** The tax part of a booking total, when the studio turns tax on. */
async function receiptTaxLine(
  totalCents: number,
): Promise<{ label: string; rate: string; cents: number; number: string } | null> {
  try {
    const [row] = await db
      .select({ taxConfig: siteSettings.taxConfig })
      .from(siteSettings)
      .limit(1);
    const config = normalizeTaxConfig(row?.taxConfig);
    if (!config.enabled) return null;
    const cents = taxFromGross(totalCents, config);
    if (cents <= 0) return null;
    return {
      label: config.label,
      rate: formatTaxRate(config.ratePercent),
      cents,
      number: config.taxNumber,
    };
  } catch {
    return null;
  }
}

/** The sender the studio typed in the admin panel, used when no key is set. */
async function settingsSender(): Promise<{ address: string; name: string }> {
  try {
    const [row] = await db
      .select({ messagingConfig: siteSettings.messagingConfig })
      .from(siteSettings)
      .limit(1);
    const config = row?.messagingConfig as MessagingConfig | undefined;
    return {
      address: config?.fromEmail?.trim() ?? '',
      name: config?.fromName?.trim() ?? '',
    };
  } catch {
    return { address: '', name: '' };
  }
}

export async function isEmailConfigured(): Promise<boolean> {
  const [key, from] = await Promise.all([
    getSecret('RESEND_API_KEY'),
    getSecret('EMAIL_FROM'),
  ]);
  return Boolean(key && from);
}

export async function sendEmail({
  to,
  subject,
  text,
  html,
  fromName,
}: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  fromName?: string;
}): Promise<EmailResult> {
  const [key, secretFrom] = await Promise.all([
    getSecret('RESEND_API_KEY'),
    getSecret('EMAIL_FROM'),
  ]);
  if (!key) {
    return { status: 'skipped', error: 'Email is not configured (RESEND_API_KEY).' };
  }
  if (!to) {
    return { status: 'failed', error: 'Missing recipient email address.' };
  }

  // The environment value wins. Otherwise use the address in the admin panel.
  const fallback = secretFrom
    ? { address: '', name: '' }
    : await settingsSender();
  const from = secretFrom ?? (fallback.address || null);
  if (!from) {
    return {
      status: 'skipped',
      error: 'Email is not configured (EMAIL_FROM or the From Email setting).',
    };
  }
  const displayName = fromName || fallback.name;
  const sender = displayName ? `${displayName} <${from}>` : from;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: sender,
        to: [to],
        subject,
        text,
        ...(html ? { html } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return { status: 'failed', error: body.message || `Email API returned ${res.status}.` };
    }
    return { status: 'sent', id: body.id };
  } catch (error) {
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : 'Email request failed.',
    };
  }
}
