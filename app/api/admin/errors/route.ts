import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { errorLogs } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ROWS = 100;

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const rows = await db
      .select()
      .from(errorLogs)
      .orderBy(desc(errorLogs.createdAt), desc(errorLogs.id))
      .limit(MAX_ROWS);
    return NextResponse.json({ errors: rows });
  } catch (error) {
    console.error('Error log read failed:', error);
    return NextResponse.json({ error: 'Could not read the error log.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await db.delete(errorLogs);
    return NextResponse.json({ cleared: true });
  } catch (error) {
    console.error('Error log clear failed:', error);
    return NextResponse.json({ error: 'Could not clear the error log.' }, { status: 500 });
  }
}
