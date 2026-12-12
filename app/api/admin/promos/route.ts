import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import { listPromos, savePromo, stopPromo, type PromoInput } from '../../../../src/lib/promo-store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    return NextResponse.json({ promos: await listPromos() });
  } catch (error) {
    console.error('Admin promo list error:', error);
    return NextResponse.json({ error: 'Could not load the codes.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as PromoInput;
    const result = await savePromo(body);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    await recordAudit({
      actor: admin.email,
      action: body.id ? 'promo.update' : 'promo.create',
      target: result.promo.code,
      detail: {
        kind: result.promo.kind,
        value: result.promo.value,
        active: result.promo.active,
      },
    });

    return NextResponse.json({ promo: result.promo });
  } catch (error) {
    console.error('Admin promo save error:', error);
    return NextResponse.json({ error: 'The code was not saved.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { id?: number };
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Code id needed.' }, { status: 400 });
    }
    const done = await stopPromo(id);
    if (!done) {
      return NextResponse.json({ error: 'That code does not exist.' }, { status: 404 });
    }
    await recordAudit({
      actor: admin.email,
      action: 'promo.stop',
      target: String(id),
      detail: {},
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Admin promo stop error:', error);
    return NextResponse.json({ error: 'The code was not stopped.' }, { status: 500 });
  }
}
