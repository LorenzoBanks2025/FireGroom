import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { adminCredentials, siteSettings } from '../../../src/db/schema.ts';
import { ensureSeeded } from '../../../src/db/seed.ts';
import {
  ensureAdminUserRecord,
  hashPasswordScrypt,
  isAdminSetupClaimed,
} from '../../../src/lib/auth-server.ts';
import { DEFAULT_ADMIN_BRANDING, normalizeAdminBranding } from '../../../src/lib/branding.ts';
import { revalidateTag } from 'next/cache';

export const dynamic = 'force-dynamic';

async function readStatus() {
  try {
    await ensureSeeded();
    const claim = await isAdminSetupClaimed();
    const [settings] = await db.select().from(siteSettings).limit(1);
    return {
      databaseReady: true,
      installed: claim.claimed || claim.envConfigured,
      businessName: settings?.businessName ?? '',
      error: null as string | null,
    };
  } catch (error) {
    console.error('Setup status error:', error);
    return {
      databaseReady: false,
      installed: false,
      businessName: '',
      error:
        'The database is not reachable. Check the SQL connection values, then run the schema push (npm run db:push).',
    };
  }
}

export async function GET() {
  const status = await readStatus();
  return NextResponse.json(status, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const status = await readStatus();
  if (!status.databaseReady) {
    return NextResponse.json({ error: status.error }, { status: 503 });
  }
  if (status.installed) {
    return NextResponse.json(
      { error: 'This deployment is already set up. Sign in at /admin.' },
      { status: 409 },
    );
  }

  try {
    const body = (await req.json()) as {
      businessName?: string;
      tagline?: string;
      address?: string;
      phone?: string;
      email?: string;
      timezone?: string;
      currency?: string;
      adminEmail?: string;
      adminPassword?: string;
      branding?: unknown;
    };

    const businessName = (body.businessName ?? '').trim().slice(0, 80);
    const email = (body.email ?? '').trim().slice(0, 120);
    const adminEmail = (body.adminEmail ?? '').trim().toLowerCase().slice(0, 120);
    const adminPassword = body.adminPassword ?? '';
    const timezone = (body.timezone ?? '').trim() || 'UTC';
    const currency = (body.currency ?? 'USD').trim().toUpperCase().slice(0, 3);

    if (businessName.length < 2) {
      return NextResponse.json({ error: 'Enter the studio name.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Enter a valid studio email.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      return NextResponse.json({ error: 'Enter a valid admin email.' }, { status: 400 });
    }
    if (adminPassword.length < 8) {
      return NextResponse.json(
        { error: 'Use an admin password of at least 8 characters.' },
        { status: 400 },
      );
    }
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    } catch {
      return NextResponse.json({ error: 'Unknown time zone.' }, { status: 400 });
    }

    const branding = normalizeAdminBranding({
      ...DEFAULT_ADMIN_BRANDING,
      ...(typeof body.branding === 'object' && body.branding ? body.branding : {}),
    });

    const [settings] = await db.select().from(siteSettings).limit(1);
    if (!settings) {
      return NextResponse.json({ error: 'Site settings are missing.' }, { status: 500 });
    }

    // Keep the mail sender in step with the studio, so confirmations work as
    // soon as the studio adds its email key.
    const messaging = {
      ...(settings.messagingConfig as Record<string, unknown>),
      fromEmail: email,
      fromName: businessName,
    };

    const [updated] = await db
      .update(siteSettings)
      .set({
        businessName,
        tagline: (body.tagline ?? settings.tagline).trim().slice(0, 160),
        address: (body.address ?? settings.address).trim().slice(0, 200),
        phone: (body.phone ?? settings.phone).trim().slice(0, 40),
        email,
        timezone,
        currency: currency || 'USD',
        messagingConfig: messaging,
        adminBranding: branding,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, settings.id))
      .returning();

    await db
      .insert(adminCredentials)
      .values({ email: adminEmail, passwordHash: hashPasswordScrypt(adminPassword) })
      .onConflictDoUpdate({
        target: adminCredentials.email,
        set: { passwordHash: hashPasswordScrypt(adminPassword) },
      });
    await ensureAdminUserRecord(`admin:${adminEmail}`, adminEmail);

    revalidateTag('public-site');

    return NextResponse.json({
      ok: true,
      email: adminEmail,
      businessName: updated.businessName,
    });
  } catch (error) {
    console.error('Setup install error:', error);
    return NextResponse.json(
      { error: 'Could not finish setup. Check the server log and try again.' },
      { status: 500 },
    );
  }
}
