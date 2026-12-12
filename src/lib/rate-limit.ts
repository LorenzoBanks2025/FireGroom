/**
 * Small in-process rate limiter. One studio per install, so a single
 * process counter is enough. Replace with Redis if you run many instances.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const globalForLimit = globalThis as typeof globalThis & {
  __fgRateBuckets?: Map<string, Bucket>;
};

const buckets =
  globalForLimit.__fgRateBuckets ?? (globalForLimit.__fgRateBuckets = new Map());

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

let callsSincePrune = 0;

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  callsSincePrune += 1;
  if (callsSincePrune >= 1000) {
    callsSincePrune = 0;
    pruneRateLimits();
  }

  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { ok: true, remaining: limit - bucket.count, retryAfterSeconds: 0 };
}

/**
 * The address to count against. A client can send its own X-Forwarded-For
 * value, so only the entry added by the proxy closest to us is trusted.
 * TRUST_PROXY_HOPS says how many proxies sit in front of this app
 * (1 for one reverse proxy, 2 for a CDN plus a proxy). Set it to 0 when the
 * app is exposed directly: then the header is ignored.
 */
export function clientKey(req: Request): string {
  const hops = Number(process.env['TRUST_PROXY_HOPS'] ?? '1');
  const trustedHops = Number.isFinite(hops) && hops > 0 ? Math.floor(hops) : 0;

  if (trustedHops > 0) {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) {
      const parts = forwarded
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        const index = Math.max(0, parts.length - trustedHops);
        return parts[index] ?? 'local';
      }
    }
    const realIp = req.headers.get('x-real-ip');
    if (realIp) return realIp.trim();
  }

  // No trustworthy header: all callers share one bucket, which is safe.
  return 'direct';
}

/**
 * Checks one caller and the whole studio. The shared bucket caps a script
 * that sends a new address in every request, which a spoofed
 * X-Forwarded-For value can do.
 */
export function rateLimitShared(
  scope: string,
  key: string,
  limit: number,
  windowMs: number,
  sharedLimit: number,
): RateLimitResult {
  const caller = rateLimit(`${scope}:${key}`, limit, windowMs);
  const shared = rateLimit(`${scope}:shared`, sharedLimit, windowMs);
  if (caller.ok && shared.ok) {
    return {
      ok: true,
      remaining: Math.min(caller.remaining, shared.remaining),
      retryAfterSeconds: 0,
    };
  }
  return {
    ok: false,
    remaining: 0,
    retryAfterSeconds: Math.max(caller.retryAfterSeconds, shared.retryAfterSeconds),
  };
}

/** Drops expired buckets so the map cannot grow without limit. */
export function pruneRateLimits(): void {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}
