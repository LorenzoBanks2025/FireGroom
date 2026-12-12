import { NextResponse } from 'next/server';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { staff, timeOffBlocks } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import { parseTimeToMinutes } from '../../../../src/lib/booking-logic.ts';
import { slotIsBlocked } from '../../../../src/lib/staff.ts';

export const dynamic = 'force-dynamic';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const url = new URL(req.url);
    const from = url.searchParams.get('from') ?? '';
    const to = url.searchParams.get('to') ?? '';

    let where = undefined;
    if (DATE_RE.test(from) && DATE_RE.test(to)) {
      where = and(gte(timeOffBlocks.date, from), lte(timeOffBlocks.date, to));
    } else if (DATE_RE.test(from)) {
      where = gte(timeOffBlocks.date, from);
    }

    const rows = await db
      .select()
      .from(timeOffBlocks)
      .where(where)
      .orderBy(asc(timeOffBlocks.date), asc(timeOffBlocks.startTime));

    const groomers = await db.select().from(staff).orderBy(asc(staff.name));

    return NextResponse.json({ blocks: rows, staff: groomers });
  } catch (error) {
    console.error('Time off list error:', error);
    return NextResponse.json({ error: 'Could not load time off.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await req.json().catch(() => ({}))) as {
      staffId?: number | null;
      date?: string;
      startTime?: string;
      endTime?: string;
      reason?: string;
    };

    const date = String(body.date ?? '');
    const startTime = String(body.startTime ?? '');
    const endTime = String(body.endTime ?? '');
    if (!DATE_RE.test(date)) {
      return NextResponse.json({ error: 'Pick a date for the time off.' }, { status: 400 });
    }
    if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
      return NextResponse.json({ error: 'Use a start and end time, for example 12:00.' }, { status: 400 });
    }
    if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
      return NextResponse.json({ error: 'The end time must be after the start time.' }, { status: 400 });
    }

    const staffId =
      body.staffId === null || body.staffId === undefined ? null : Number(body.staffId);
    if (staffId !== null && (!Number.isFinite(staffId) || staffId <= 0)) {
      return NextResponse.json({ error: 'Pick a groomer or leave it empty.' }, { status: 400 });
    }
    if (staffId !== null) {
      const [member] = await db.select().from(staff).where(eq(staff.id, staffId)).limit(1);
      if (!member) {
        return NextResponse.json({ error: 'That groomer does not exist.' }, { status: 404 });
      }
    }

    // Skip a window that is already closed, so the diary has no doubles.
    const sameDay = await db
      .select()
      .from(timeOffBlocks)
      .where(eq(timeOffBlocks.date, date));
    const clash = sameDay.some((row) => {
      const sameScope = (row.staffId ?? null) === staffId;
      if (!sameScope) return false;
      return (
        parseTimeToMinutes(startTime) < parseTimeToMinutes(row.endTime) &&
        parseTimeToMinutes(row.startTime) < parseTimeToMinutes(endTime)
      );
    });
    if (clash) {
      return NextResponse.json(
        { error: 'That time is already closed for these people.' },
        { status: 409 },
      );
    }

    const [created] = await db
      .insert(timeOffBlocks)
      .values({
        staffId,
        date,
        startTime,
        endTime,
        reason: String(body.reason ?? '').trim().slice(0, 200),
      })
      .returning();

    // A quick check with the shared rule keeps the two sides in step.
    const covered = slotIsBlocked({
      date,
      time: startTime,
      durationMinutes: parseTimeToMinutes(endTime) - parseTimeToMinutes(startTime),
      blocks: [created],
      ...(staffId === null ? {} : { staffId }),
    });

    await recordAudit({
      actor: admin.email,
      action: 'timeoff.create',
      target: `${date} ${startTime}-${endTime}`,
      detail: { staffId, covered },
    });

    return NextResponse.json({ block: created }, { status: 201 });
  } catch (error) {
    console.error('Time off save error:', error);
    return NextResponse.json({ error: 'Could not save this time off.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const id = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Time off id required' }, { status: 400 });
    }
    const [removed] = await db
      .delete(timeOffBlocks)
      .where(eq(timeOffBlocks.id, id))
      .returning();
    if (!removed) {
      return NextResponse.json({ error: 'That time off does not exist.' }, { status: 404 });
    }
    await recordAudit({
      actor: admin.email,
      action: 'timeoff.delete',
      target: `${removed.date} ${removed.startTime}-${removed.endTime}`,
      detail: { staffId: removed.staffId },
    });
    return NextResponse.json({ deletedId: id });
  } catch (error) {
    console.error('Time off delete error:', error);
    return NextResponse.json({ error: 'Could not remove this time off.' }, { status: 500 });
  }
}
