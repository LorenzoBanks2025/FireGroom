import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { errorLogs } from '../db/schema.ts';
import { checkErrorSpike } from './alerts.ts';

export interface ErrorContext {
  route?: string;
  method?: string;
  digest?: string;
  level?: 'error' | 'warning';
}

const MAX_MESSAGE = 2000;
const MAX_STACK = 8000;
const RETENTION_DAYS = 90;

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return 'Unknown error';
  }
}

/**
 * Saves one server error so the studio owner can see it in the admin panel.
 * It never throws: logging must not turn a handled error into a crash.
 */
export async function logServerError(
  error: unknown,
  context: ErrorContext = {},
): Promise<void> {
  const message = messageOf(error).slice(0, MAX_MESSAGE);
  const stack = (error instanceof Error ? (error.stack ?? '') : '').slice(0, MAX_STACK);
  const digest =
    context.digest ??
    (typeof error === 'object' && error !== null && 'digest' in error
      ? String((error as { digest?: unknown }).digest ?? '')
      : '');

  try {
    await db.insert(errorLogs).values({
      level: context.level ?? 'error',
      message,
      stack,
      route: (context.route ?? '').slice(0, 300),
      method: (context.method ?? '').slice(0, 10),
      digest: digest.slice(0, 100),
    });
    // Keep the table small without a scheduled job.
    await db.execute(
      sql.raw(
        `DELETE FROM error_logs WHERE created_at < now() - interval '${RETENTION_DAYS} days'`,
      ),
    );
    // A burst of errors tells the owner at once. This never blocks the log
    // and never changes the answer the request already gave.
    void checkErrorSpike().catch(() => undefined);
  } catch (logError) {
    console.error('Could not save the error log entry:', message, logError);
  }
}
