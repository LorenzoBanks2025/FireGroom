import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendDueReminders } from '../../../../src/lib/reminders.ts';
import { sendDueReviewRequests } from '../../../../src/lib/reviews.ts';
import { refreshStaleCalendars } from '../../../../src/lib/busy-calendar-sync.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function matchesSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readSecret(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (header && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }
  return new URL(req.url).searchParams.get('secret');
}

async function run(req: Request) {
  const expected = process.env['CRON_SECRET'];
  if (!expected) {
    // Never leave the job open by accident.
    return NextResponse.json({ error: 'CRON_SECRET is not set.' }, { status: 503 });
  }
  if (!matchesSecret(readSecret(req), expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // The same secret runs both jobs. The reminder job keeps its own
    // behaviour and its own counters, so neither can hide the other.
    const result = await sendDueReminders();
    const reviewRequests = await sendDueReviewRequests();
    // The same run keeps the owner's own calendar fresh for the slot filter.
    const busyCalendars = await refreshStaleCalendars();
    return NextResponse.json({ ok: true, ...result, reviewRequests, busyCalendars });
  } catch (error) {
    console.error('Reminder job error:', error);
    return NextResponse.json({ error: 'Reminder job failed.' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
