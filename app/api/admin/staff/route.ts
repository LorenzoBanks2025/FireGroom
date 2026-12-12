import { NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { staff } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import type { StaffMember } from '../../../../src/lib/types.ts';

export const dynamic = 'force-dynamic';

function toMember(row: typeof staff.$inferSelect): StaffMember {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    colorHex: row.colorHex,
    notes: row.notes,
    commissionPercent: row.commissionPercent,
    active: row.active,
  };
}

function normalizeColor(value: unknown): string {
  const text = String(value ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : '#0f766e';
}

function clampPercent(value: unknown): number {
  const number = Math.round(Number(value ?? 0));
  if (!Number.isFinite(number)) return 0;
  return Math.min(100, Math.max(0, number));
}

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const rows = await db
      .select()
      .from(staff)
      .orderBy(desc(staff.active), asc(staff.name));
    return NextResponse.json({ staff: rows.map(toMember) });
  } catch (error) {
    console.error('Staff list error:', error);
    return NextResponse.json({ error: 'Could not load groomers.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await req.json().catch(() => ({}))) as {
      id?: number;
      name?: string;
      email?: string;
      phone?: string;
      colorHex?: string;
      notes?: string;
      commissionPercent?: number;
      active?: boolean;
    };

    const name = String(body.name ?? '').trim().slice(0, 120);
    if (!name) {
      return NextResponse.json({ error: 'A groomer needs a name.' }, { status: 400 });
    }

    const values = {
      name,
      email: String(body.email ?? '').trim().slice(0, 200),
      phone: String(body.phone ?? '').trim().slice(0, 40),
      colorHex: normalizeColor(body.colorHex),
      notes: String(body.notes ?? '').trim().slice(0, 2000),
      commissionPercent: clampPercent(body.commissionPercent),
      active: body.active === undefined ? true : Boolean(body.active),
    };

    if (body.id) {
      const [updated] = await db
        .update(staff)
        .set(values)
        .where(eq(staff.id, Number(body.id)))
        .returning();
      if (!updated) {
        return NextResponse.json({ error: 'That groomer does not exist.' }, { status: 404 });
      }
      await recordAudit({
        actor: admin.email,
        action: 'staff.save',
        target: String(updated.id),
        detail: { name: updated.name, active: updated.active },
      });
      return NextResponse.json({ staff: toMember(updated) });
    }

    const [created] = await db.insert(staff).values(values).returning();
    await recordAudit({
      actor: admin.email,
      action: 'staff.create',
      target: String(created.id),
      detail: { name: created.name },
    });
    return NextResponse.json({ staff: toMember(created) }, { status: 201 });
  } catch (error) {
    console.error('Staff save error:', error);
    return NextResponse.json({ error: 'Could not save this groomer.' }, { status: 500 });
  }
}

/** Deletes the groomer for good. Visits keep their history through a null link. */
export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const id = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Groomer id required' }, { status: 400 });
    }
    const [removed] = await db.delete(staff).where(eq(staff.id, id)).returning();
    if (!removed) {
      return NextResponse.json({ error: 'That groomer does not exist.' }, { status: 404 });
    }
    await recordAudit({
      actor: admin.email,
      action: 'staff.delete',
      target: String(id),
      detail: { name: removed.name },
    });
    return NextResponse.json({ deletedId: id });
  } catch (error) {
    console.error('Staff delete error:', error);
    return NextResponse.json({ error: 'Could not remove this groomer.' }, { status: 500 });
  }
}
