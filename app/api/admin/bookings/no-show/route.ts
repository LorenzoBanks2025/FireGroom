import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { bookings, notificationLogs, siteSettings } from '../../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../../src/lib/audit.ts';
import type { PaymentConfig } from '../../../../../src/lib/types.ts';
import {
  captureNoShowFee,
  noShowFeeCents,
  readNoShowConfig,
} from '../../../../../src/lib/payments/no-show.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Marks one visit as a miss, and takes the studio's no-show fee.
 *
 * The fee comes from money the studio already holds. When a card is on file
 * with a hold, the route charges the fee from it and lets the rest go. When no
 * card is on file, the route records the fee the studio must collect in person.
 * It never refunds and never stores a card number.
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      id?: number;
      bookingCode?: string;
      /** 'charge' applies the studio rule. 'waive' cancels the fee. */
      mode?: 'charge' | 'waive';
    };

    const mode = body.mode === 'waive' ? 'waive' : 'charge';
    const code = (body.bookingCode ?? '').trim();
    const id = Number(body.id);

    let booking: typeof bookings.$inferSelect | undefined;
    if (code) {
      [booking] = await db.select().from(bookings).where(eq(bookings.bookingCode, code)).limit(1);
    } else if (Number.isFinite(id) && id > 0) {
      [booking] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
    } else {
      return NextResponse.json({ error: 'Booking id or code required' }, { status: 400 });
    }

    if (!booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }
    if (booking.status === 'completed') {
      return NextResponse.json(
        { error: 'This visit is finished, so it is not a no-show.' },
        { status: 400 },
      );
    }
    if (booking.noShow) {
      return NextResponse.json(
        { error: 'This visit is already marked as a no-show.' },
        { status: 409 },
      );
    }

    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const config = readNoShowConfig(settingsRow?.noShowConfig);
    const currency = settingsRow?.currency ?? 'USD';

    if (mode === 'waive') {
      const [updated] = await db
        .update(bookings)
        .set({
          noShow: true,
          noShowAt: new Date(),
          noShowFeeCents: 0,
          status: 'cancelled',
          cancelledBy: 'studio',
          cancelReason: 'No-show. The fee is waived.',
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();

      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'payment',
        type: 'no_show',
        recipient: booking.bookingCode,
        subjectOrPreview: 'Marked as a no-show. The fee is waived.',
        status: 'sent',
      });
      await recordAudit({
        actor: admin.email,
        action: 'booking.no_show_waive',
        target: booking.bookingCode,
        detail: { totalCents: booking.totalCents, amountPaidCents: booking.amountPaidCents },
      });

      return NextResponse.json({
        booking: updated,
        fee: { action: 'none', feeCents: 0, coveredCents: 0, dueCents: 0 },
        moneyNote: 'The visit is marked as a no-show. The studio takes no fee.',
      });
    }

    // The deposit the studio asked for, so keep_deposit knows its share.
    const paymentConfig = settingsRow?.paymentConfig as PaymentConfig | undefined;
    const depositPercent = Number(paymentConfig?.depositPercent ?? 0);
    const depositCents =
      depositPercent > 0 && depositPercent < 100
        ? Math.round((booking.totalCents * depositPercent) / 100)
        : booking.amountPaidCents;

    const decision = noShowFeeCents({
      config,
      totalCents: booking.totalCents,
      amountPaidCents: booking.amountPaidCents,
      amountAuthorizedCents: booking.amountAuthorizedCents,
      depositCents,
      currency,
    });

    // Money the studio must take from the hold now.
    const fromHold =
      decision.action === 'capture_hold'
        ? Math.max(0, decision.coveredCents - booking.amountPaidCents)
        : 0;

    if (fromHold > 0) {
      const charged = await captureNoShowFee({
        bookingCode: booking.bookingCode,
        amountCents: fromHold,
      });
      if (!charged.ok) {
        return NextResponse.json(
          { error: charged.error ?? 'The fee charge did not go through.' },
          { status: 502 },
        );
      }
    }

    // Money the studio now holds for the missed visit. A 'collect' fee is not
    // taken yet, so only the covered part goes on the record.
    const feeTakenCents = decision.coveredCents;

    const [updated] = await db
      .update(bookings)
      .set({
        noShow: true,
        noShowAt: new Date(),
        noShowFeeCents: feeTakenCents,
        status: 'cancelled',
        cancelledBy: 'studio',
        cancelReason:
          decision.feeCents > 0
            ? `No-show. Fee: ${(feeTakenCents / 100).toFixed(2)} ${currency}.`
            : 'No-show. No fee applied.',
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id))
      .returning();

    await db.insert(notificationLogs).values({
      bookingId: booking.id,
      channel: 'payment',
      type: 'no_show',
      recipient: booking.bookingCode,
      subjectOrPreview: decision.note,
      status: 'sent',
    });

    await recordAudit({
      actor: admin.email,
      action: 'booking.no_show',
      target: booking.bookingCode,
      detail: {
        action: decision.action,
        feeCents: decision.feeCents,
        coveredCents: decision.coveredCents,
        dueCents: decision.dueCents,
        totalCents: booking.totalCents,
      },
    });

    return NextResponse.json({
      booking: updated,
      fee: {
        action: decision.action,
        feeCents: decision.feeCents,
        coveredCents: decision.coveredCents,
        dueCents: decision.dueCents,
      },
      moneyNote: decision.note,
    });
  } catch (error) {
    console.error('Admin no-show error:', error);
    return NextResponse.json({ error: 'The no-show was not recorded.' }, { status: 500 });
  }
}
