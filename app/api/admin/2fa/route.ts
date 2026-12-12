import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { adminCredentials } from '../../../../src/db/schema.ts';
import {
  getAdminCredentialByEmail,
  verifyAdminRequest,
  verifyPasswordScrypt,
} from '../../../../src/lib/auth-server.ts';
import {
  encryptSecretValue,
  isSecretStorageReady,
  readSecretValue,
} from '../../../../src/lib/secrets.ts';
import {
  formatTotpSecret,
  generateTotpSecret,
  totpAuthUrl,
  verifyTotpCode,
} from '../../../../src/lib/totp.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function currentCredential(email: string) {
  return email ? getAdminCredentialByEmail(email) : null;
}

export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cred = await currentCredential(admin.email);
  return NextResponse.json({
    hasAccount: Boolean(cred),
    enabled: Boolean(cred?.totpEnabledAt),
    email: admin.email,
  });
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cred = await currentCredential(admin.email);
  if (!cred) {
    return NextResponse.json(
      {
        error:
          'Two-factor sign-in needs the admin account from /setup. This session uses the ADMIN_PASSCODE value.',
      },
      { status: 400 },
    );
  }

  let body: {
    action?: 'start' | 'enable' | 'disable';
    secret?: string;
    code?: string;
    password?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Send a JSON body.' }, { status: 400 });
  }

  if (body.action === 'start') {
    // The secret only becomes active after the admin shows a valid code.
    const secret = generateTotpSecret();
    return NextResponse.json({
      secret,
      formattedSecret: formatTotpSecret(secret),
      otpauthUrl: totpAuthUrl(secret, cred.email, 'FireGroom'),
    });
  }

  if (body.action === 'enable') {
    // The password is required too, so a stolen session token alone cannot
    // attach an authenticator to the account.
    if (!verifyPasswordScrypt(body.password ?? '', cred.passwordHash)) {
      return NextResponse.json({ error: 'That password is not correct.' }, { status: 401 });
    }
    if (!isSecretStorageReady()) {
      return NextResponse.json(
        {
          error:
            'Set SECRET_ENCRYPTION_KEY in the server environment first. The app must encrypt the two-factor secret.',
        },
        { status: 500 },
      );
    }

    const secret = (body.secret ?? '').trim().toUpperCase();
    if (!/^[A-Z2-7]{16,64}$/.test(secret)) {
      return NextResponse.json({ error: 'Start the setup again.' }, { status: 400 });
    }
    if (!verifyTotpCode(secret, body.code ?? '')) {
      return NextResponse.json(
        { error: 'That code is not valid. Try the next code from the app.' },
        { status: 400 },
      );
    }

    const encrypted = encryptSecretValue(secret);
    if (!encrypted) {
      return NextResponse.json(
        { error: 'Could not encrypt the secret. Check SECRET_ENCRYPTION_KEY.' },
        { status: 500 },
      );
    }

    await db
      .update(adminCredentials)
      .set({ totpSecret: encrypted, totpEnabledAt: new Date() })
      .where(eq(adminCredentials.id, cred.id));
    return NextResponse.json({ enabled: true });
  }

  if (body.action === 'disable') {
    if (!verifyPasswordScrypt(body.password ?? '', cred.passwordHash)) {
      return NextResponse.json({ error: 'That password is not correct.' }, { status: 401 });
    }
    if (!verifyTotpCode(readSecretValue(cred.totpSecret), body.code ?? '')) {
      return NextResponse.json(
        { error: 'That code is not valid. Try the next code from the app.' },
        { status: 400 },
      );
    }
    await db
      .update(adminCredentials)
      .set({ totpSecret: null, totpEnabledAt: null })
      .where(eq(adminCredentials.id, cred.id));
    return NextResponse.json({ enabled: false });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
