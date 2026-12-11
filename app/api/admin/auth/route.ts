import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { db } from '../../../../src/db/index.ts';
import { adminCredentials } from '../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import {
  ensureAdminUserRecord,
  getAdminCredentialByEmail,
  hashPasswordScrypt,
  isAdminSetupClaimed,
  signAdminSessionToken,
  verifyAdminRequest,
  verifyPasswordScrypt,
} from '../../../../src/lib/auth-server.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const setupState = await isAdminSetupClaimed();
    const verified = await verifyAdminRequest(req);
    return NextResponse.json({
      ...setupState,
      authenticated: Boolean(verified),
      user: verified,
    });
  } catch (error) {
    console.error('Admin auth status error:', error);
    return NextResponse.json({ error: 'Auth status failed' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = (await req.json()) as {
      action?: 'claim' | 'login';
      email?: string;
      password?: string;
    };

    const action = body.action;
    const email = (body.email ?? '').trim().toLowerCase() || 'admin@firegroom.studio';
    const password = body.password ?? '';

    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters.' },
        { status: 400 },
      );
    }

    const setupState = await isAdminSetupClaimed();

    if (action === 'claim') {
      if (setupState.envConfigured || setupState.claimed) {
        return NextResponse.json(
          { error: 'Admin account has already been claimed. Please sign in.' },
          { status: 409 },
        );
      }
      const passwordHash = hashPasswordScrypt(password);
      await db.insert(adminCredentials).values({
        email,
        passwordHash,
      });
      await ensureAdminUserRecord(`admin:${email}`, email);
      const token = signAdminSessionToken(email);
      return NextResponse.json({ token, email });
    }

    if (action === 'login') {
      const cred = await getAdminCredentialByEmail(email);
      if (cred) {
        if (!verifyPasswordScrypt(password, cred.passwordHash)) {
          return NextResponse.json(
            { error: 'Invalid email or admin password.' },
            { status: 401 },
          );
        }
        const token = signAdminSessionToken(cred.email);
        return NextResponse.json({ token, email: cred.email });
      }

      const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
      if (envPasscode && !envPasscode.startsWith('MY_')) {
        const a = Buffer.from(password);
        const b = Buffer.from(envPasscode);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return NextResponse.json({ error: 'Invalid admin passcode.' }, { status: 401 });
        }
        await ensureAdminUserRecord(`admin:${email}`, email);
        const token = signAdminSessionToken(email);
        return NextResponse.json({ token, email });
      }

      return NextResponse.json(
        { error: 'Invalid email or admin password.' },
        { status: 401 },
      );
    }

    return NextResponse.json({ error: 'Invalid auth action.' }, { status: 400 });
  } catch (error) {
    console.error('Admin auth POST error:', error);
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
