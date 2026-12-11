import { NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import {
  blogPosts,
  bookings,
  cmsPages,
  services,
  siteSettings,
} from '../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import { generateAvailableTimeSlots } from '../../../../src/lib/booking-logic.ts';
import type { OperatingDay, PaymentConfig, SiteSettingsData } from '../../../../src/lib/types.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const dateParam = url.searchParams.get('date');

    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const serviceRows = await db
      .select()
      .from(services)
      .where(eq(services.active, true))
      .orderBy(asc(services.sortOrder), asc(services.id));
    const pageRows = await db.select().from(cmsPages);
    const postRows = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.published, true))
      .orderBy(desc(blogPosts.publishedAt));

    let availableSlots: Array<{ time: string; label: string; available: boolean }> = [];
    if (dateParam && settingsRow) {
      const existingBookings = await db
        .select({
          appointmentTime: bookings.appointmentTime,
          status: bookings.status,
        })
        .from(bookings)
        .where(eq(bookings.appointmentDate, dateParam));

      const bookedTimes = existingBookings
        .filter((b) => b.status !== 'cancelled')
        .map((b) => b.appointmentTime);

      availableSlots = generateAvailableTimeSlots(
        dateParam,
        settingsRow.operatingHours as OperatingDay[],
        settingsRow.slotIntervalMinutes,
        bookedTimes,
      );
    }

    const rawPayment = settingsRow?.paymentConfig as PaymentConfig | undefined;
    const publicGateways = rawPayment
      ? Object.entries(rawPayment.gateways)
          .filter(([, cfg]) => cfg.enabled)
          .map(([id, cfg]) => ({
            id,
            label: cfg.label,
            instructions: cfg.instructions,
            accountHandle: id === 'venmo' || id === 'cashapp' ? cfg.accountHandle : '',
          }))
      : [];

    return NextResponse.json({
      settings: settingsRow
        ? ({
            ...settingsRow,
          } as unknown as SiteSettingsData)
        : null,
      publicGateways,
      services: serviceRows,
      pages: pageRows,
      posts: postRows,
      availableSlots,
    });
  } catch (error) {
    console.error('Bootstrap API error:', error);
    return NextResponse.json(
      { error: 'Failed to load studio configuration.' },
      { status: 500 },
    );
  }
}
