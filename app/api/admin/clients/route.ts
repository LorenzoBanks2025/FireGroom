import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { clients, dogs } from '../../../../src/db/schema.ts';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      entity: 'client' | 'dog';
      id: number;
      notes?: string;
      vaccinated?: boolean;
      smsOptIn?: boolean;
    };

    if (!body.id || !body.entity) {
      return NextResponse.json({ error: 'Entity and id required' }, { status: 400 });
    }

    if (body.entity === 'client') {
      const updates: Record<string, unknown> = {};
      if (body.notes !== undefined) updates.notes = body.notes;
      if (body.smsOptIn !== undefined) updates.smsOptIn = body.smsOptIn;
      const [updated] = await db
        .update(clients)
        .set(updates)
        .where(eq(clients.id, body.id))
        .returning();
      return NextResponse.json({ client: updated });
    }

    const updates: Record<string, unknown> = {};
    if (body.notes !== undefined) updates.notes = body.notes;
    if (body.vaccinated !== undefined) updates.vaccinated = body.vaccinated;
    const [updated] = await db
      .update(dogs)
      .set(updates)
      .where(eq(dogs.id, body.id))
      .returning();
    return NextResponse.json({ dog: updated });
  } catch (error) {
    console.error('Admin client/dog update error:', error);
    return NextResponse.json({ error: 'Failed to update record' }, { status: 500 });
  }
}
