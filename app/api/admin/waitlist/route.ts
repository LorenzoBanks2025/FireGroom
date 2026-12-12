import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { siteSettings, waitlistEntries } from '../../../../src/db/schema.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import { sendSms } from '../../../../src/lib/notifications/sms.ts';
import {
  buildSlotOffer,
  isWaitlistStatus,
  listWaitlist,
  waitingForId,
} from '../../../../src/lib/waitlist.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    return NextResponse.json({ entries: await listWaitlist() });
  } catch (error) {
    console.error('Admin waitlist list error:', error);
    return NextResponse.json({ error: 'Could not load the waiting list.' }, { status: 500 });
  }
}

/**
 * Moves one entry, or sends the offer.
 * The answer reports the real delivery of each message, never a guess.
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'status' | 'notify';
      id?: number;
      status?: string;
    };
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Entry id required.' }, { status: 400 });
    }

    const entry = await waitingForId(id);
    if (!entry) {
      return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });
    }

    if (body.action === 'notify') {
      const [settings] = await db
        .select({
          businessName: siteSettings.businessName,
          phone: siteSettings.phone,
        })
        .from(siteSettings)
        .limit(1);
      const studio = settings?.businessName ?? '';
      const origin = (process.env['APP_URL'] ?? '').replace(/\/+$/, '');
      const link = `${origin}/booking`;
      const text = buildSlotOffer({
        studioName: studio,
        clientName: entry.clientName,
        date: entry.preferredDate,
        time: entry.preferredTime,
        link,
      });

      const emailResult = entry.email
        ? await sendEmail({
            to: entry.email,
            subject: `${studio || 'The studio'}: a slot may be free`,
            text,
            fromName: studio,
          })
        : { status: 'skipped' as const, error: 'No email address.' };
      const smsResult = entry.phone
        ? await sendSms({ to: entry.phone, body: text })
        : { status: 'skipped' as const, error: 'No phone number.' };

      const delivered =
        emailResult.status === 'sent' || smsResult.status === 'sent';

      if (delivered) {
        await db
          .update(waitlistEntries)
          .set({ status: 'offered', notifiedAt: new Date() })
          .where(eq(waitlistEntries.id, id));
      }

      await recordAudit({
        actor: admin.email,
        action: 'waitlist.notify',
        target: String(id),
        detail: { email: emailResult.status, sms: smsResult.status },
      });

      return NextResponse.json({
        ok: delivered,
        delivered,
        email: emailResult.status,
        sms: smsResult.status,
        error: delivered
          ? undefined
          : emailResult.error || smsResult.error || 'No message went out.',
        entries: await listWaitlist(),
      });
    }

    if (!isWaitlistStatus(body.status)) {
      return NextResponse.json({ error: 'Unknown waiting list state.' }, { status: 400 });
    }

    await db
      .update(waitlistEntries)
      .set({ status: body.status })
      .where(eq(waitlistEntries.id, id));

    await recordAudit({
      actor: admin.email,
      action: 'waitlist.status',
      target: String(id),
      detail: { status: body.status },
    });

    return NextResponse.json({ ok: true, entries: await listWaitlist() });
  } catch (error) {
    console.error('Admin waitlist update error:', error);
    return NextResponse.json({ error: 'The waiting list did not change.' }, { status: 500 });
  }
}
