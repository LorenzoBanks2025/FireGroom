import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../src/lib/audit.ts';
import {
  SECRET_DEFINITIONS,
  deleteSecret,
  getSecret,
  getSecretSource,
  isKnownSecret,
  isSecretStorageReady,
  maskSecret,
  setSecret,
} from '../../../../src/lib/secrets.ts';

export const dynamic = 'force-dynamic';

async function requireAdmin(req: Request) {
  const admin = await verifyAdminRequest(req);
  return admin;
}

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const secrets = await Promise.all(
    SECRET_DEFINITIONS.map(async (definition) => {
      const [source, value] = await Promise.all([
        getSecretSource(definition.name),
        getSecret(definition.name),
      ]);
      return {
        ...definition,
        source,
        hint: value ? maskSecret(value) : null,
      };
    }),
  );

  return NextResponse.json({ encryptionReady: isSecretStorageReady(), secrets });
}

export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { name?: string; value?: string };
  const name = (body.name ?? '').trim();
  const value = (body.value ?? '').trim();

  if (!isKnownSecret(name)) {
    return NextResponse.json({ error: 'Unknown key name.' }, { status: 400 });
  }
  if (!value || value.length > 4096) {
    return NextResponse.json({ error: 'Enter a value of 1 to 4096 characters.' }, { status: 400 });
  }
  if (!isSecretStorageReady()) {
    return NextResponse.json(
      {
        error:
          'Set SECRET_ENCRYPTION_KEY or SESSION_SECRET in the environment before saving keys in the app.',
      },
      { status: 409 },
    );
  }

  const saved = await setSecret(name, value);
  if (!saved) {
    return NextResponse.json({ error: 'Could not encrypt the value.' }, { status: 500 });
  }

  // The key name only. The value is never written to the log.
  await recordAudit({
    actor: admin.email,
    action: 'secret.save',
    target: name,
    detail: { source: 'database' },
  });

  return NextResponse.json({
    ok: true,
    name,
    source: 'database',
    hint: maskSecret(value),
  });
}

export async function DELETE(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const name = new URL(req.url).searchParams.get('name') ?? '';
  if (!isKnownSecret(name)) {
    return NextResponse.json({ error: 'Unknown key name.' }, { status: 400 });
  }

  await deleteSecret(name);
  await recordAudit({ actor: admin.email, action: 'secret.delete', target: name });
  return NextResponse.json({ ok: true, name, source: await getSecretSource(name) });
}
