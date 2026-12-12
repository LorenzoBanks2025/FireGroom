/**
 * Real transactional email through Resend.
 * Without RESEND_API_KEY the call returns 'skipped' instead of pretending to send.
 */
export interface EmailResult {
  status: 'sent' | 'skipped' | 'failed';
  id?: string;
  error?: string;
}

import { getSecret } from '../secrets.ts';

export async function isEmailConfigured(): Promise<boolean> {
  const [key, from] = await Promise.all([
    getSecret('RESEND_API_KEY'),
    getSecret('EMAIL_FROM'),
  ]);
  return Boolean(key && from);
}

export async function sendEmail({
  to,
  subject,
  text,
  html,
  fromName,
}: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  fromName?: string;
}): Promise<EmailResult> {
  const [key, from] = await Promise.all([
    getSecret('RESEND_API_KEY'),
    getSecret('EMAIL_FROM'),
  ]);
  if (!key || !from) {
    return { status: 'skipped', error: 'Email is not configured (RESEND_API_KEY, EMAIL_FROM).' };
  }
  if (!to) {
    return { status: 'failed', error: 'Missing recipient email address.' };
  }

  const sender = fromName ? `${fromName} <${from}>` : from;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: sender,
        to: [to],
        subject,
        text,
        ...(html ? { html } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return { status: 'failed', error: body.message || `Email API returned ${res.status}.` };
    }
    return { status: 'sent', id: body.id };
  } catch (error) {
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : 'Email request failed.',
    };
  }
}
