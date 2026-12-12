/**
 * Real SMS through the Twilio REST API.
 * Without Twilio credentials the call returns 'skipped' instead of pretending to send.
 */
export interface SmsResult {
  status: 'sent' | 'skipped' | 'failed';
  id?: string;
  error?: string;
}

import { getSecret } from '../secrets.ts';

export async function isSmsConfigured(): Promise<boolean> {
  const values = await Promise.all([
    getSecret('TWILIO_ACCOUNT_SID'),
    getSecret('TWILIO_AUTH_TOKEN'),
    getSecret('TWILIO_FROM_NUMBER'),
  ]);
  return values.every(Boolean);
}

export async function sendSms({
  to,
  body,
}: {
  to: string;
  body: string;
}): Promise<SmsResult> {
  const [sid, token, from] = await Promise.all([
    getSecret('TWILIO_ACCOUNT_SID'),
    getSecret('TWILIO_AUTH_TOKEN'),
    getSecret('TWILIO_FROM_NUMBER'),
  ]);
  if (!sid || !token || !from) {
    return {
      status: 'skipped',
      error: 'SMS is not configured (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).',
    };
  }
  if (!to) {
    return { status: 'failed', error: 'Missing recipient phone number.' };
  }

  const params = new URLSearchParams({ To: to, From: from, Body: body });

  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      return { status: 'failed', error: data.message || `SMS API returned ${res.status}.` };
    }
    return { status: 'sent', id: data.sid };
  } catch (error) {
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : 'SMS request failed.',
    };
  }
}
