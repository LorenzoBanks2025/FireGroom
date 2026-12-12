import { NextResponse } from 'next/server';
import { db } from '../../../../src/db/index.ts';
import { notificationLogs, siteSettings } from '../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import { clientKey, rateLimit, rateLimitShared } from '../../../../src/lib/rate-limit.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import {
  CLIENT_SESSION_COOKIE,
  SESSION_DAYS,
  cleanEmail,
  clientSummary,
  consumeLoginToken,
  createLoginToken,
  createSession,
  findClientByEmail,
  normalizeClientAccountConfig,
  pruneClientKeys,
  readCookie,
  readSession,
  revokeSession,
} from '../../../../src/lib/client-account.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAME_ANSWER =
  'If that email address is on file, a sign-in link is on its way. Check your inbox and spam folder.';

function tooMany(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: 'Too many requests. Please wait a few minutes.' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } },
  );
}

function originOf(req: Request): string {
  const fromEnv = process.env['APP_URL']?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  return new URL(req.url).origin;
}

/** The studio details the page shows, plus the money rules. */
function studioOf(settingsRow: typeof siteSettings.$inferSelect | undefined) {
  return {
    name: settingsRow?.businessName ?? 'The studio',
    phone: settingsRow?.phone ?? '',
    email: settingsRow?.email ?? '',
    currency: settingsRow?.currency ?? 'USD',
    allowRebook: normalizeClientAccountConfig(settingsRow?.clientAccountConfig).allowRebook,
  };
}

/** The signed-in client's visits, dogs and money. */
export async function GET(req: Request) {
  const limit = rateLimitShared('client-view', clientKey(req), 60, 10 * 60_000, 400);
  if (!limit.ok) return tooMany(limit.retryAfterSeconds);

  try {
    await ensureSeeded();
    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const config = normalizeClientAccountConfig(settingsRow?.clientAccountConfig);
    if (!config.enabled) {
      return NextResponse.json({ error: 'The client page is closed.' }, { status: 404 });
    }

    const sessionToken = readCookie(req, CLIENT_SESSION_COOKIE);
    const clientId = sessionToken ? await readSession(sessionToken) : null;
    if (!clientId) {
      return NextResponse.json(
        { error: 'Please sign in with the link we email you.' },
        { status: 401 },
      );
    }

    const summary = await clientSummary(clientId);
    if (!summary) {
      await revokeSession(sessionToken);
      return NextResponse.json({ error: 'This account is gone.' }, { status: 401 });
    }

    return NextResponse.json({
      signedIn: true,
      ...summary,
      studio: studioOf(settingsRow),
    });
  } catch (error) {
    console.error('Client account view error:', error);
    return NextResponse.json({ error: 'Could not load your visits.' }, { status: 500 });
  }
}

/** Ask for a link, spend a link, or sign out. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: 'request_link' | 'sign_in' | 'sign_out';
    email?: string;
    token?: string;
  };

  try {
    await ensureSeeded();

    if (body.action === 'request_link') {
      const limit = rateLimitShared('client-link', clientKey(req), 5, 15 * 60_000, 40);
      if (!limit.ok) return tooMany(limit.retryAfterSeconds);

      const email = cleanEmail(body.email ?? '');
      if (!email || !email.includes('@')) {
        return NextResponse.json(
          { error: 'Type the email address you booked with.' },
          { status: 400 },
        );
      }
      // A second cap on the address itself, so one mailbox cannot be flooded.
      const perEmail = rateLimit(`client-link-email:${email}`, 3, 15 * 60_000);
      if (!perEmail.ok) return tooMany(perEmail.retryAfterSeconds);

      const [settingsRow] = await db.select().from(siteSettings).limit(1);
      const config = normalizeClientAccountConfig(settingsRow?.clientAccountConfig);
      if (!config.enabled) {
        return NextResponse.json({ error: 'The client page is closed.' }, { status: 404 });
      }

      const client = await findClientByEmail(email);
      let status = 'skipped';
      if (client) {
        const { token, expiresAt } = await createLoginToken(
          client.id,
          config.linkExpiryMinutes,
        );
        const link = `${originOf(req)}/client?t=${token}`;
        const studioName = settingsRow?.businessName ?? 'The studio';
        const sent = await sendEmail({
          to: client.email,
          subject: `${studioName}: your sign-in link`,
          text: [
            `Hello ${client.fullName},`,
            '',
            'Use this link to see your visits, receipts and dogs.',
            link,
            '',
            `The link works one time and stops after ${config.linkExpiryMinutes} minutes.`,
            `It is valid until ${expiresAt.toISOString()}.`,
            '',
            'If you did not ask for this, ignore this email.',
            '',
            studioName,
          ].join('\n'),
          fromName: studioName,
        });
        status = sent.status;
        await db.insert(notificationLogs).values({
          channel: 'email',
          type: 'client_login',
          recipient: client.email,
          subjectOrPreview: 'Sign-in link for the client page.',
          status: sent.status,
        });
      }

      // The same answer either way, so this cannot be used to find clients.
      // The delivery result stays in the log and never leaves the server.
      void status;
      return NextResponse.json({ ok: true, message: SAME_ANSWER });
    }

    if (body.action === 'sign_in') {
      const limit = rateLimitShared('client-signin', clientKey(req), 10, 10 * 60_000, 60);
      if (!limit.ok) return tooMany(limit.retryAfterSeconds);

      const clientId = await consumeLoginToken((body.token ?? '').trim());
      if (!clientId) {
        return NextResponse.json(
          { error: 'This link is used or too old. Please ask for a new one.' },
          { status: 400 },
        );
      }

      const [settingsRow] = await db.select().from(siteSettings).limit(1);
      const session = await createSession(clientId);
      const summary = await clientSummary(clientId);
      if (!summary) {
        return NextResponse.json({ error: 'This account is gone.' }, { status: 400 });
      }

      await pruneClientKeys();

      const res = NextResponse.json({
        signedIn: true,
        ...summary,
        studio: studioOf(settingsRow),
      });
      res.cookies.set(CLIENT_SESSION_COOKIE, session.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_DAYS * 24 * 60 * 60,
      });
      return res;
    }

    if (body.action === 'sign_out') {
      const sessionToken = readCookie(req, CLIENT_SESSION_COOKIE);
      if (sessionToken) await revokeSession(sessionToken);
      const res = NextResponse.json({ ok: true });
      res.cookies.set(CLIENT_SESSION_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      });
      return res;
    }

    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    console.error('Client account action error:', error);
    return NextResponse.json(
      { error: 'Could not complete that. Please try again.' },
      { status: 500 },
    );
  }
}
