import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { sendEmail } from '../../../../../src/lib/notifications/email.ts';
import { sendSms } from '../../../../../src/lib/notifications/sms.ts';
import { getSecret } from '../../../../../src/lib/secrets.ts';

export const dynamic = 'force-dynamic';

/** Sends one real message, or checks the Stripe key, with the saved settings. */
export async function POST(req: Request) {
  if (!(await verifyAdminRequest(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { service?: string; to?: string };
  const service = body.service ?? '';
  const to = (body.to ?? '').trim();

  if (service === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return NextResponse.json({ ok: false, message: 'Enter a valid email address.' }, { status: 400 });
    }
    const result = await sendEmail({
      to,
      subject: 'FireGroom test email',
      text: 'This is a test message from your studio console. Email is set up correctly.',
    });
    return NextResponse.json({
      ok: result.status === 'sent',
      message:
        result.status === 'sent'
          ? `Test email sent to ${to}. Check the inbox.`
          : `Email not sent: ${(result.error ?? result.status).replace(/\.$/, '')}.`,
    });
  }

  if (service === 'sms') {
    if (to.replace(/\D/g, '').length < 8) {
      return NextResponse.json({ ok: false, message: 'Enter a phone number with country code.' }, { status: 400 });
    }
    const result = await sendSms({
      to,
      body: 'FireGroom test message. SMS is set up correctly.',
    });
    return NextResponse.json({
      ok: result.status === 'sent',
      message:
        result.status === 'sent'
          ? `Test SMS sent to ${to}.`
          : `SMS not sent: ${(result.error ?? result.status).replace(/\.$/, '')}.`,
    });
  }

  if (service === 'stripe') {
    const key = await getSecret('STRIPE_SECRET_KEY');
    if (!key) {
      return NextResponse.json({ ok: false, message: 'Add the Stripe secret key first.' });
    }
    try {
      const res = await fetch('https://api.stripe.com/v1/balance', {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return NextResponse.json({
          ok: false,
          message: data.error?.message ?? `Stripe returned ${res.status}.`,
        });
      }
      return NextResponse.json({ ok: true, message: 'Stripe accepted the key.' });
    } catch {
      return NextResponse.json({ ok: false, message: 'Could not reach Stripe.' });
    }
  }

  return NextResponse.json({ error: 'Unknown service.' }, { status: 400 });
}
