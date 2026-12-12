import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import {
  checkForUpdates,
  readLicenceFromDb,
  saveLicenceKey,
  saveLicenceUpdateUrl,
} from '../../../../src/lib/licence.ts';
import { readLicenceConfig } from '../../../../src/lib/licence-rules.ts';

export const dynamic = 'force-dynamic';

/** The licence state. No key value is ever returned to the browser. */
export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const licence = await readLicenceFromDb();
  return NextResponse.json({
    licence: { ...licence, key: licence.key ? 'saved' : '' },
    version: process.env.APP_VERSION ?? '1.0.0',
  });
}

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      key?: string;
      updateUrl?: string;
      action?: 'check_updates';
      removeKey?: boolean;
    };

    if (body.action === 'check_updates') {
      const config = await readLicenceFromDb();
      const result = await checkForUpdates(config);
      await saveLicenceUpdateUrl(config.updateUrl);
      return NextResponse.json({ update: result, licence: { ...config, key: config.key ? 'saved' : '' } });
    }

    if (body.removeKey) {
      const { config } = await saveLicenceKey('');
      await recordAudit({ actor: admin.email, action: 'licence.remove', target: 'settings' });
      return NextResponse.json({ licence: { ...config, key: '' } });
    }

    // The update address may come alone, or together with a new key.
    let savedUrl = false;
    if (typeof body.updateUrl === 'string') {
      await saveLicenceUpdateUrl(body.updateUrl);
      await recordAudit({ actor: admin.email, action: 'licence.update_url', target: 'settings' });
      savedUrl = true;
    }

    if (typeof body.key !== 'string') {
      if (savedUrl) {
        const current = await readLicenceFromDb();
        return NextResponse.json({ licence: { ...current, key: current.key ? 'saved' : '' } });
      }
      return NextResponse.json({ error: 'Send a key or an update address.' }, { status: 400 });
    }

    const { config, check } = await saveLicenceKey(body.key);
    // Only the outcome is logged, never the key itself.
    await recordAudit({
      actor: admin.email,
      action: 'licence.save',
      target: check.licensee || 'settings',
      detail: { status: check.status, plan: check.plan, expiresAt: check.expiresAt },
    });

    return NextResponse.json({
      licence: { ...readLicenceConfig(config), key: config.key ? 'saved' : '' },
      check: { status: check.status, reason: check.reason },
    });
  } catch (error) {
    console.error('Licence route error:', error);
    return NextResponse.json({ error: 'The licence could not be saved.' }, { status: 500 });
  }
}
