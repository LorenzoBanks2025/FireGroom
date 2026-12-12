import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { adminCredentials } from '../../../../src/db/schema.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import { consumeResetToken, issueResetToken } from '../../../../src/lib/password-reset.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import { clientKey, rateLimitShared } from '../../../../src/lib/rate-limit.ts';
import { readSecretValue } from '../../../../src/lib/secrets.ts';
import {
  ensureAdminUserRecord,
  getAdminCredentialByEmail,
  hashPasswordScrypt,
  isAdminSetupClaimed,
  signAdminSessionToken,
  verifyAdminRequest,
  verifyPasswordScrypt,
} from '../../../../src/lib/auth-server.ts';
import { verifyTotpCode } from '../../../../src/lib/totp.ts';
import { consumeRecoveryCode } from '../../../../src/lib/recovery-codes.ts';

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
  // One shared limit per address for login, claim and password reset, so a
  // script cannot guess passwords or flood the reset mail box.
  const limit = rateLimitShared('admin-auth', clientKey(req), 20, 10 * 60 * 1000, 200);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many attempts. Wait a few minutes and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  try {
    await ensureSeeded();
    const body = (await req.json()) as {
      action?: 'claim' | 'login' | 'request_reset' | 'reset';
      email?: string;
      password?: string;
      token?: string;
      totp?: string;
      /** A recovery code may take the place of the 6-digit code. */
      code?: string;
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

      // A reset also turns two-factor off, so a lost phone cannot lock the
      // studio out, and it ends every session opened before the reset. The
      // reset link already needs the admin mailbox.
      await db
        .update(adminCredentials)
        .set({
          passwordHash: hashPasswordScrypt(password),
          totpSecret: null,
          totpEnabledAt: null,
          sessionVersion: (cred.sessionVersion ?? 0) + 1,
        })
        .where(eq(adminCredentials.id, cred.id));

      return NextResponse.json({ ok: true, email: cred.email, twoFactorReset: true });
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
      const token = signAdminSessionToken(email, 0);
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

        // Second factor: a 6-digit code, or a one-use recovery code when the
        // phone is lost. Both come in the same field.
        if (cred.totpEnabledAt) {
          const secret = readSecretValue(cred.totpSecret);
          const code = (body.totp ?? body.code ?? '').trim();
          if (!code) {
            return NextResponse.json(
              {
                error: 'Enter the 6-digit code from your authenticator app.',
                twoFactorRequired: true,
                recoveryAllowed: true,
              },
              { status: 401 },
            );
          }

          const totpOk = Boolean(secret) && verifyTotpCode(secret, code);
          const usedRecoveryCode = totpOk ? false : await consumeRecoveryCode(cred.id, code);

          if (!totpOk && !usedRecoveryCode) {
            return NextResponse.json(
              {
                error: 'That two-factor code is not valid. Try the next code.',
                twoFactorRequired: true,
                recoveryAllowed: true,
              },
              { status: 401 },
            );
          }

          const token = signAdminSessionToken(cred.email, cred.sessionVersion ?? 0);
          return NextResponse.json({
            token,
            email: cred.email,
            ...(usedRecoveryCode ? { usedRecoveryCode: true } : {}),
          });
        }

        const token = signAdminSessionToken(cred.email, cred.sessionVersion ?? 0);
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
        const token = signAdminSessionToken(email, 0);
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
