import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import {
  countRecentErrors,
  readAlertConfig,
  sendOwnerAlert,
} from '../../../../src/lib/alerts.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The alert settings as the server sees them, plus the last hour of errors. */
export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [config, errorsLastHour] = await Promise.all([readAlertConfig(), countRecentErrors()]);
  return NextResponse.json({ config, errorsLastHour });
}

/** Sends one test alert so the studio can prove the address works. */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await sendOwnerAlert({
    key: 'test',
    force: true,
    subject: 'FireGroom: test alert',
    body: [
      `This is a test alert from ${admin.email}.`,
      'If you can read this, owner alerts reach the studio mailbox.',
      '',
      `Sent at ${new Date().toISOString()}`,
    ].join('\n'),
  });

  if (result === 'sent') {
    return NextResponse.json({ result, message: 'Test alert sent.' });
  }
  if (result === 'skipped') {
    return NextResponse.json(
      {
        result,
        error:
          'Turn alerts on and add an address first, and add RESEND_API_KEY with a From Email.',
      },
      { status: 400 },
    );
  }
  return NextResponse.json(
    { result, error: 'The email service did not accept the test alert. Check the email keys.' },
    { status: 502 },
  );
}
