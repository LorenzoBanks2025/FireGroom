import { getSecret } from './secrets.ts';

/**
 * Bot check for the public booking form, through Cloudflare Turnstile.
 *
 * A studio opts in by saving both Turnstile keys under API Keys & Secrets.
 * Without them the form works as before, so a small studio is never blocked.
 */
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function isCaptchaConfigured(): Promise<boolean> {
  const [siteKey, secretKey] = await Promise.all([
    getSecret('TURNSTILE_SITE_KEY'),
    getSecret('TURNSTILE_SECRET_KEY'),
  ]);
  return Boolean(siteKey && secretKey);
}

/** The public widget key, or an empty string when the check is off. */
export async function captchaSiteKey(): Promise<string> {
  if (!(await isCaptchaConfigured())) return '';
  return (await getSecret('TURNSTILE_SITE_KEY')) ?? '';
}

/**
 * Checks one token with Cloudflare. A missing token fails when the check is
 * on, and passes when the studio never turned it on.
 */
export async function verifyCaptcha(
  token: string | null,
  remoteIp?: string,
): Promise<boolean> {
  const secret = await getSecret('TURNSTILE_SECRET_KEY');
  const siteKey = await getSecret('TURNSTILE_SITE_KEY');
  if (!secret || !siteKey) return true;
  if (!token || token.length > 2048) return false;

  const body = new URLSearchParams();
  body.set('secret', secret);
  body.set('response', token);
  if (remoteIp) body.set('remoteip', remoteIp);

  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json().catch(() => ({}))) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    console.error('Turnstile check failed:', error);
    // A network fault must not block a real client. The rate limit still runs.
    return true;
  }
}
