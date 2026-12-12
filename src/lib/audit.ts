import { desc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminAuditLogs } from '../db/schema.ts';

export interface AuditEntry {
  /** Admin email that made the change. */
  actor: string;
  /** Short verb, for example 'refund' or 'settings.save'. */
  action: string;
  /** What changed: a booking code, a secret name, 'settings'. */
  target?: string;
  /** Extra facts that help an owner later. */
  detail?: Record<string, unknown>;
}

/**
 * Writes one line to the audit log. A failed write never breaks the action the
 * admin asked for, so the error is only logged.
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await db.insert(adminAuditLogs).values({
      actor: entry.actor.slice(0, 200),
      action: entry.action.slice(0, 80),
      target: (entry.target ?? '').slice(0, 200),
      detail: entry.detail ?? {},
    });
  } catch (error) {
    console.error('Audit log write failed:', error);
  }
}

export async function listAudit(limit = 200): Promise<
  Array<{
    id: number;
    actor: string;
    action: string;
    target: string;
    detail: Record<string, unknown>;
    createdAt: string;
  }>
> {
  const rows = await db
    .select()
    .from(adminAuditLogs)
    .orderBy(desc(adminAuditLogs.id))
    .limit(Math.min(Math.max(limit, 1), 500));
  return rows.map((row) => ({
    id: row.id,
    actor: row.actor,
    action: row.action,
    target: row.target,
    detail: (row.detail ?? {}) as Record<string, unknown>,
    createdAt: row.createdAt.toISOString(),
  }));
}
