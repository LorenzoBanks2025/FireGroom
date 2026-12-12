import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { services, siteSettings } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { normalizeAdminBranding } from '../../../../src/lib/branding.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      kind: 'settings' | 'service' | 'service_delete';
      settings?: Record<string, unknown>;
      service?: {
        id?: number;
        slug: string;
        name: string;
        category: 'package' | 'addon';
        description: string;
        durationMinutes: number;
        priceSmall: number;
        priceMedium: number;
        priceLarge: number;
        priceXl: number;
        features: string[];
        imageUrl: string;
        popular: boolean;
        active: boolean;
        sortOrder: number;
      };
      serviceId?: number;
    };

    if (body.kind === 'settings' && body.settings) {
      const [current] = await db.select().from(siteSettings).limit(1);
      if (!current) {
        return NextResponse.json({ error: 'Settings missing' }, { status: 404 });
      }
      const allowed: Record<string, unknown> = { updatedAt: new Date() };
      const fields = [
        'businessName',
        'tagline',
        'logoUrl',
        'phone',
        'email',
        'address',
        'timezone',
        'currency',
        'cancellationWindowHours',
        'slotIntervalMinutes',
        'activeThemeId',
        'operatingHours',
        'seoConfig',
        'analyticsConfig',
        'messagingConfig',
        'paymentConfig',
        'calendarSyncConfig',
        'adminBranding',
        'noShowConfig',
        'taxConfig',
        'creditsConfig',
        'reviewsConfig',
        'alertConfig',
        'clientAccountConfig',
        'licenceConfig',
      ];
      for (const f of fields) {
        if (body.settings[f] !== undefined) {
          allowed[f] = body.settings[f];
        }
      }
      if (body.settings['adminBranding'] !== undefined) {
        allowed['adminBranding'] = normalizeAdminBranding(body.settings['adminBranding']);
      }
      const [updated] = await db
        .update(siteSettings)
        .set(allowed)
        .where(eq(siteSettings.id, current.id))
        .returning();
      revalidateTag('public-site');
      // Only the field names are logged, never the values.
      await recordAudit({
        actor: admin.email,
        action: 'settings.save',
        target: 'settings',
        detail: {
          fields: Object.keys(body.settings).filter(
            (key) => body.settings?.[key] !== undefined,
          ),
        },
      });
      return NextResponse.json({ settings: updated });
    }

    if (body.kind === 'service' && body.service) {
      const s = body.service;
      if (s.id) {
        const [updated] = await db
          .update(services)
          .set({
            slug: s.slug,
            name: s.name,
            category: s.category,
            description: s.description,
            durationMinutes: Number(s.durationMinutes),
            priceSmall: Number(s.priceSmall),
            priceMedium: Number(s.priceMedium),
            priceLarge: Number(s.priceLarge),
            priceXl: Number(s.priceXl),
            features: s.features ?? [],
            imageUrl: s.imageUrl || '/images/service_bath_brush_1797009466146.jpg',
            popular: Boolean(s.popular),
            active: Boolean(s.active),
            sortOrder: Number(s.sortOrder) || 0,
          })
          .where(eq(services.id, s.id))
          .returning();
        revalidateTag('public-site');
        await recordAudit({
          actor: admin.email,
          action: 'service.save',
          target: updated.slug,
          detail: { id: updated.id, name: updated.name },
        });
        return NextResponse.json({ service: updated });
      }
      const [created] = await db
        .insert(services)
        .values({
          slug: s.slug,
          name: s.name,
          category: s.category,
          description: s.description,
          durationMinutes: Number(s.durationMinutes),
          priceSmall: Number(s.priceSmall),
          priceMedium: Number(s.priceMedium),
          priceLarge: Number(s.priceLarge),
          priceXl: Number(s.priceXl),
          features: s.features ?? [],
          imageUrl: s.imageUrl || '/images/service_bath_brush_1797009466146.jpg',
          popular: Boolean(s.popular),
          active: Boolean(s.active),
          sortOrder: Number(s.sortOrder) || 10,
        })
        .returning();
      revalidateTag('public-site');
      await recordAudit({
        actor: admin.email,
        action: 'service.save',
        target: created.slug,
        detail: { id: created.id, name: created.name, created: true },
      });
      return NextResponse.json({ service: created });
    }

    if (body.kind === 'service_delete' && body.serviceId) {
      await db.delete(services).where(eq(services.id, body.serviceId));
      revalidateTag('public-site');
      await recordAudit({
        actor: admin.email,
        action: 'service.delete',
        target: String(body.serviceId),
      });
      return NextResponse.json({ deletedId: body.serviceId });
    }

    return NextResponse.json({ error: 'Invalid configuration payload' }, { status: 400 });
  } catch (error) {
    console.error('Admin settings update error:', error);
    return NextResponse.json({ error: 'Failed to save configuration' }, { status: 500 });
  }
}
