import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { listAudit } from '../../../../src/lib/audit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Recent admin actions, newest first. */
export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    return NextResponse.json({ entries: await listAudit(200) });
  } catch (error) {
    console.error('Audit log read failed:', error);
    return NextResponse.json({ error: 'Could not read the audit log.' }, { status: 500 });
  }
}
