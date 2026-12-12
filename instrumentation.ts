/**
 * Next.js calls this for every uncaught error in a route handler, server
 * component or server action. One hook catches the whole app.
 *
 * The error log needs Postgres, so it only loads in the Node.js runtime.
 */
export async function onRequestError(
  error: unknown,
  request: { path?: string; method?: string },
  context: { routePath?: string; routerKind?: string; routeType?: string },
): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { logServerError } = await import('./src/lib/error-log.ts');
    await logServerError(error, {
      route: context?.routePath || request?.path || 'unknown',
      method: request?.method ?? '',
    });
  }
}
