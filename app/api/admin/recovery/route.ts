import { NextResponse } from 'next/server';
import { getAdminCredentialByEmail, verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import {
  generateRecoveryCodes,
  remainingRecoveryCodes,
} from '../../../../src/lib/recovery-codes.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** How many recovery codes the signed-in admin still has. */
export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cred = await getAdminCredentialByEmail(admin.email);
  if (!cred) {
    return NextResponse.json({ remaining: 0, enabled: false });
  }

  return NextResponse.json({
    remaining: await remainingRecoveryCodes(cred.id),
    enabled: Boolean(cred.totpEnabledAt),
  });
}

/** Makes a new set of eight codes. The old set stops working at once. */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cred = await getAdminCredentialByEmail(admin.email);
  if (!cred) {
    return NextResponse.json(
      { error: 'Recovery codes need the admin account from the setup wizard.' },
      { status: 400 },
    );
  }
  if (!cred.totpEnabledAt) {
    return NextResponse.json(
      { error: 'Turn two-factor sign-in on first. Recovery codes replace its 6-digit code.' },
      { status: 409 },
    );
  }

  const codes = await generateRecoveryCodes(cred.id);
  await recordAudit({
    actor: admin.email,
    action: 'recovery_codes.create',
    target: 'two_factor',
    detail: { count: codes.length },
  });

  return NextResponse.json({ codes });
}
