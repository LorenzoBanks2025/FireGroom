import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { adminCredentials } from '../../../../src/db/schema.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import { consumeResetToken, issueResetToken } from '../../../../src/lib/password-reset.ts';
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
      action?: 'claim' | 'login' | 'request_reset' | 'reset';
      email?: string;
      password?: string;
      token?: string;
    };

    const action = body.action;
    const email = (body.email ?? '').trim().toLowerCase() || 'admin@firegroom.studio';
    const password = body.password ?? '';

    if (action === 'request_reset') {
      // Same answer every time so nobody can probe which email exists.
      const neutral = {
        ok: true,
        message: 'If that email is registered, a reset link was sent.',
      };
      const requestedEmail = (body.email ?? '').trim().toLowerCase();
      if (!requestedEmail) return NextResponse.json(neutral);

      try {
        const cred = await getAdminCredentialByEmail(requestedEmail);
        if (cred) {
          const token = await issueResetToken(cred.email);
          const base =
            (process.env['APP_URL'] ?? '').replace(/\/+$/, '') || new URL(req.url).origin;
          const link = `${base}/admin?reset=${encodeURIComponent(token)}&email=${encodeURIComponent(cred.email)}`;
          const subject = 'Reset your admin password';
          const text = `Use this link to set a new admin password. It expires in 60 minutes.\n\n${link}\n\nIf you did not ask for this, ignore this email.`;
          const html = `<p>Use the link below to set a new admin password. It expires in 60 minutes.</p><p><a href="${link}">Set a new password</a></p><p>If you did not ask for this, ignore this email.</p>`;
          await sendEmail({ to: cred.email, subject, text, html });
        }
      } catch (error) {
        console.error('Admin password reset email error:', error);
      }

      return NextResponse.json(neutral);
    }

    if (action === 'reset') {
      const resetEmail = (body.email ?? '').trim().toLowerCase();
      const token = (body.token ?? '').trim();
      if (!resetEmail || !token) {
        return NextResponse.json(
          { error: 'This reset link is incomplete.' },
          { status: 400 },
        );
      }
      if (!password || password.length < 8) {
        return NextResponse.json(
          { error: 'Password must be at least 8 characters.' },
          { status: 400 },
        );
      }

      const valid = await consumeResetToken(resetEmail, token);
      const cred = valid ? await getAdminCredentialByEmail(resetEmail) : null;
      if (!valid || !cred) {
        return NextResponse.json(
          { error: 'That reset link is invalid or has expired.' },
          { status: 401 },
        );
      }

      await db
        .update(adminCredentials)
        .set({ passwordHash: hashPasswordScrypt(password) })
        .where(eq(adminCredentials.id, cred.id));

      return NextResponse.json({ ok: true, email: cred.email });
    }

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
