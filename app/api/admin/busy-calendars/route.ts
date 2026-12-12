import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { busyCalendars } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import {
  readFeed,
  refreshBusyCalendar,
  toBusyCalendar,
} from '../../../../src/lib/busy-calendar-sync.ts';

export const dynamic = 'force-dynamic';

/** Only https is accepted: an iCal key must not cross the network in clear. */
function cleanUrl(value: unknown): string | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'https:') return null;
    // Strip any password the owner pasted by mistake.
    parsed.username = '';
    parsed.password = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const rows = await db.select().from(busyCalendars).orderBy(asc(busyCalendars.id));
    return NextResponse.json({ calendars: rows.map(toBusyCalendar) });
  } catch (error) {
    console.error('Busy calendar list error:', error);
    return NextResponse.json({ error: 'Could not load the calendars.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      id?: number;
      label?: string;
      url?: string;
      active?: boolean;
    };

    if (body.action === 'refresh') {
      const id = Number(body.id);
      if (!Number.isFinite(id) || id <= 0) {
        return NextResponse.json({ error: 'Calendar id required' }, { status: 400 });
      }
      const calendar = await refreshBusyCalendar(id);
      if (!calendar) {
        return NextResponse.json({ error: 'That calendar does not exist.' }, { status: 404 });
      }
      await recordAudit({
        actor: admin.email,
        action: 'busy_calendar.refresh',
        target: String(id),
        detail: { events: calendar.eventCount, error: calendar.lastError },
      });
      return NextResponse.json({ calendar });
    }

    const label = String(body.label ?? '').trim().slice(0, 80) || 'My calendar';
    const id = Number(body.id);
    if (Number.isFinite(id) && id > 0) {
      // The owner may change the label or the switch without the address.
      const values: Record<string, unknown> = { label };
      if (body.url !== undefined && String(body.url).trim() !== '') {
        const nextUrl = cleanUrl(body.url);
        if (!nextUrl) {
          return NextResponse.json(
            { error: 'Paste the private https address of the calendar.' },
            { status: 400 },
          );
        }
        values['url'] = nextUrl;
      }
      if (body.active !== undefined) values['active'] = Boolean(body.active);
      const [updated] = await db
        .update(busyCalendars)
        .set(values)
        .where(eq(busyCalendars.id, id))
        .returning();
      if (!updated) {
        return NextResponse.json({ error: 'That calendar does not exist.' }, { status: 404 });
      }
      await recordAudit({
        actor: admin.email,
        action: 'busy_calendar.save',
        target: String(id),
        detail: { label: updated.label, active: updated.active },
      });
      return NextResponse.json({ calendar: toBusyCalendar(updated) });
    }

    const url = cleanUrl(body.url);
    if (!url) {
      return NextResponse.json(
        { error: 'Paste the private https address of the calendar.' },
        { status: 400 },
      );
    }

    const [created] = await db
      .insert(busyCalendars)
      .values({ label, url, events: [] })
      .returning();

    // Read it now, so the owner sees the result at once.
    const { events, error } = await readFeed(url);
    const [saved] = await db
      .update(busyCalendars)
      .set({ events, lastError: error.slice(0, 300), lastFetchedAt: new Date() })
      .where(eq(busyCalendars.id, created.id))
      .returning();

    await recordAudit({
      actor: admin.email,
      action: 'busy_calendar.create',
      target: String(created.id),
      // The address is private, so only the count and the error go in the log.
      detail: { label, events: events.length, error },
    });

    return NextResponse.json(
      { calendar: toBusyCalendar(saved), events: events.length, error },
      { status: 201 },
    );
  } catch (error) {
    console.error('Busy calendar save error:', error);
    return NextResponse.json({ error: 'Could not save this calendar.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const id = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Calendar id required' }, { status: 400 });
    }
    const [removed] = await db.delete(busyCalendars).where(eq(busyCalendars.id, id)).returning();
    if (!removed) {
      return NextResponse.json({ error: 'That calendar does not exist.' }, { status: 404 });
    }
    await recordAudit({
      actor: admin.email,
      action: 'busy_calendar.delete',
      target: String(id),
      detail: { label: removed.label },
    });
    return NextResponse.json({ deletedId: id });
  } catch (error) {
    console.error('Busy calendar delete error:', error);
    return NextResponse.json({ error: 'Could not remove this calendar.' }, { status: 500 });
  }
}
