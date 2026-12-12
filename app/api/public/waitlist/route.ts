import { NextResponse } from 'next/server';
import { db } from '../../../../src/db/index.ts';
import { siteSettings, waitlistEntries } from '../../../../src/db/schema.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import { clientKey, rateLimitShared } from '../../../../src/lib/rate-limit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * A client asks for an earlier slot than the calendar shows.
 * The studio sees the entry in the admin panel and sends the offer.
 */
export async function POST(req: Request) {
  const limit = rateLimitShared('waitlist', clientKey(req), 3, 10 * 60_000, 20);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      clientName?: string;
      email?: string;
      phone?: string;
      serviceName?: string;
      preferredDate?: string;
      preferredTime?: string;
      notes?: string;
    };

    const clientName = (body.clientName ?? '').trim().slice(0, 120);
    const email = (body.email ?? '').trim().slice(0, 200);
    const phone = (body.phone ?? '').trim().slice(0, 40);
    if (!clientName) {
      return NextResponse.json({ error: 'Please give your name.' }, { status: 400 });
    }
    if (!email && !phone) {
      return NextResponse.json(
        { error: 'Please give an email address or a phone number.' },
        { status: 400 },
      );
    }

    const [created] = await db
      .insert(waitlistEntries)
      .values({
        clientName,
        email,
        phone,
        serviceName: (body.serviceName ?? '').trim().slice(0, 120),
        preferredDate: (body.preferredDate ?? '').trim().slice(0, 10),
        preferredTime: (body.preferredTime ?? '').trim().slice(0, 10),
        notes: (body.notes ?? '').trim().slice(0, 500),
      })
      .returning({ id: waitlistEntries.id, preferredDate: waitlistEntries.preferredDate });

    // A real confirmation, only when email is set up. The answer says what
    // actually happened, so the page never claims a message that did not go out.
    let confirmation: 'sent' | 'skipped' | 'failed' | 'none' = 'none';
    if (email) {
      const [settings] = await db
        .select({ businessName: siteSettings.businessName, phone: siteSettings.phone })
        .from(siteSettings)
        .limit(1);
      const studio = settings?.businessName ?? 'the studio';
      const when = created?.preferredDate ? ` for ${created.preferredDate}` : '';
      const sent = await sendEmail({
        to: email,
        subject: `${studio}: you are on the waiting list`,
        text: [
          `Thank you, ${clientName}. You are on the waiting list${when}.`,
          '',
          'We will contact you as soon as a slot frees up.',
          settings?.phone ? `Studio phone: ${settings.phone}` : '',
          '',
          studio,
        ]
          .filter((line) => line !== '')
          .join('\n'),
        fromName: studio,
      });
      confirmation = sent.status;
    }

    return NextResponse.json({ ok: true, id: created?.id ?? null, confirmation });
  } catch (error) {
    console.error('Waitlist join error:', error);
    return NextResponse.json({ error: 'The waiting list did not save.' }, { status: 500 });
  }
}
