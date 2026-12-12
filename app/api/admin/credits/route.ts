import { NextResponse } from 'next/server';
import { db } from '../../../../src/db/index.ts';
import { eq } from 'drizzle-orm';
import { clients, siteSettings } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import {
  applyCreditToBooking,
  createCredit,
  creditsConfig,
  listCredits,
  returnCreditForBooking,
  voidCredit,
} from '../../../../src/lib/credits.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [credits, config] = await Promise.all([listCredits(), creditsConfig()]);
    return NextResponse.json({ credits, config });
  } catch (error) {
    console.error('Admin credit list error:', error);
    return NextResponse.json({ error: 'Could not load credits.' }, { status: 500 });
  }
}

/** Sends the code to the person who will spend it. Never reports a false send. */
async function emailCredit(params: {
  code: string;
  label: string;
  amountCents: number;
  message: string;
  to: string;
  studioName: string;
  expiry: string;
}): Promise<{ status: string; error?: string }> {
  if (!params.to) return { status: 'skipped', error: 'No email address for this credit.' };
  const money = `$${(params.amountCents / 100).toFixed(2)}`;
  const lines = [
    `${params.studioName} has a credit ready for you.`,
    '',
    `${params.label}: ${money}`,
    `Code: ${params.code}`,
    params.expiry ? `Use it before ${params.expiry}.` : '',
    params.message ? `Message: ${params.message}` : '',
    '',
    'Show this code at the studio, or give it to the studio when you book.',
  ].filter((line) => line !== '');
  const result = await sendEmail({
    to: params.to,
    subject: `Your ${params.studioName} gift code ${params.code}`,
    text: lines.join('\n'),
    fromName: params.studioName,
  });
  return { status: result.status, ...(result.error ? { error: result.error } : {}) };
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'create' | 'apply' | 'void' | 'return';
      kind?: 'pack' | 'gift_card' | 'credit';
      label?: string;
      amountCents?: number;
      sessionsTotal?: number;
      clientId?: number | null;
      clientEmail?: string;
      buyerName?: string;
      buyerEmail?: string;
      recipientName?: string;
      recipientEmail?: string;
      message?: string;
      creditCode?: string;
      bookingCode?: string;
      id?: number;
      reason?: string;
    };

    if (body.action === 'create') {
      const kind = body.kind === 'pack' || body.kind === 'credit' ? body.kind : 'gift_card';
      const amount = Math.round(Number(body.amountCents));
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: 'Enter an amount above zero.' }, { status: 400 });
      }
      if (kind === 'pack') {
        const sessions = Math.round(Number(body.sessionsTotal));
        if (!Number.isFinite(sessions) || sessions <= 0) {
          return NextResponse.json({ error: 'A pack needs a number of visits.' }, { status: 400 });
        }
      }

      // A typed email ties the credit to a client who already booked before.
      let clientId = body.clientId ?? null;
      const clientEmail = (body.clientEmail ?? '').trim().toLowerCase();
      if (!clientId && clientEmail) {
        const [known] = await db
          .select({ id: clients.id })
          .from(clients)
          .where(eq(clients.email, clientEmail))
          .limit(1);
        clientId = known?.id ?? null;
      }

      const credit = await createCredit({
        kind,
        label: body.label,
        amountCents: amount,
        sessionsTotal: body.sessionsTotal,
        clientId,
        buyerName: body.buyerName,
        buyerEmail: body.buyerEmail,
        recipientName: body.recipientName,
        recipientEmail: body.recipientEmail,
        message: body.message,
        actor: admin.email,
      });

      const [settingsRow] = await db
        .select({ businessName: siteSettings.businessName })
        .from(siteSettings)
        .limit(1);

      const to =
        (body.recipientEmail ?? '').trim() || (body.buyerEmail ?? '').trim();
      const delivery = await emailCredit({
        code: credit.code,
        label: credit.label,
        amountCents: credit.amountCents,
        message: credit.message,
        to,
        studioName: settingsRow?.businessName ?? 'FireGroom',
        expiry: credit.expiresAt ? credit.expiresAt.slice(0, 10) : '',
      });

      await recordAudit({
        actor: admin.email,
        action: 'credit.create',
        target: credit.code,
        detail: { kind, amountCents: credit.amountCents, sessions: credit.sessionsTotal },
      });

      return NextResponse.json({ credit, delivery });
    }

    if (body.action === 'apply') {
      const code = (body.creditCode ?? '').trim();
      const bookingCode = (body.bookingCode ?? '').trim();
      if (!code || !bookingCode) {
        return NextResponse.json({ error: 'Credit code and booking code are both needed.' }, { status: 400 });
      }
      const result = await applyCreditToBooking({
        creditCode: code,
        bookingCode,
        actor: admin.email,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error ?? 'The credit was not applied.' }, { status: 400 });
      }
      await recordAudit({
        actor: admin.email,
        action: 'credit.apply',
        target: bookingCode.toUpperCase(),
        detail: { creditCode: code.toUpperCase(), appliedCents: result.appliedCents },
      });
      return NextResponse.json({
        appliedCents: result.appliedCents,
        balanceCents: result.balanceCents,
        booking: result.booking,
      });
    }

    if (body.action === 'return') {
      const bookingCode = (body.bookingCode ?? '').trim();
      if (!bookingCode) {
        return NextResponse.json({ error: 'Booking code needed.' }, { status: 400 });
      }
      const result = await returnCreditForBooking({ bookingCode, actor: admin.email });
      if (!result.ok) {
        return NextResponse.json({ error: 'That visit has no credit to return.' }, { status: 400 });
      }
      await recordAudit({
        actor: admin.email,
        action: 'credit.return',
        target: bookingCode.toUpperCase(),
        detail: { returnedCents: result.returnedCents },
      });
      return NextResponse.json({ returnedCents: result.returnedCents });
    }

    if (body.action === 'void') {
      const id = Number(body.id);
      if (!Number.isFinite(id) || id <= 0) {
        return NextResponse.json({ error: 'Credit id needed.' }, { status: 400 });
      }
      const done = await voidCredit({ id, actor: admin.email, reason: body.reason });
      if (!done) {
        return NextResponse.json({ error: 'That credit is already empty.' }, { status: 400 });
      }
      await recordAudit({
        actor: admin.email,
        action: 'credit.void',
        target: String(id),
        detail: { reason: body.reason ?? '' },
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown credit action.' }, { status: 400 });
  } catch (error) {
    console.error('Admin credit error:', error);
    return NextResponse.json({ error: 'The credit change did not go through.' }, { status: 500 });
  }
}
