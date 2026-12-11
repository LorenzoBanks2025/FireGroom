import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ status: 'ok', service: 'firegroom' });
  } catch (error) {
    console.error('Healthcheck error:', error);
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}
