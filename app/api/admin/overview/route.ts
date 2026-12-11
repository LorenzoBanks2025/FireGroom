import { NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import {
  blogPosts,
  bookings,
  clients,
  cmsPages,
  dogs,
  notificationLogs,
  services,
  siteSettings,
} from '../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await ensureSeeded();

    // All reads are independent, so they go out together.
    const [
      settingsRows,
      serviceRows,
      pageRows,
      postRows,
      clientRows,
      dogRows,
      bookingRows,
      logRows,
    ] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(services).orderBy(asc(services.sortOrder), asc(services.id)),
      db.select().from(cmsPages).orderBy(asc(cmsPages.id)),
      db.select().from(blogPosts).orderBy(desc(blogPosts.publishedAt)),
      db.select().from(clients).orderBy(desc(clients.createdAt)),
      db.select().from(dogs).orderBy(asc(dogs.name)),
      db
        .select({ booking: bookings, client: clients })
        .from(bookings)
        .innerJoin(clients, eq(bookings.clientId, clients.id))
        .orderBy(desc(bookings.appointmentDate), asc(bookings.appointmentTime)),
      db
        .select()
        .from(notificationLogs)
        .orderBy(desc(notificationLogs.createdAt))
        .limit(50),
    ]);
    const settingsRow = settingsRows[0];

    const flatBookings = bookingRows.map(({ booking, client }) => ({
      ...booking,
      clientName: client.fullName,
      clientEmail: client.email,
      clientPhone: client.phone,
    }));

    return NextResponse.json({
      admin,
      settings: settingsRow,
      services: serviceRows,
      pages: pageRows,
      posts: postRows,
      clients: clientRows,
      dogs: dogRows,
      bookings: flatBookings,
      notificationLogs: logRows,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    return NextResponse.json({ error: 'Failed to load admin workspace' }, { status: 500 });
  }
}
