/**
 * Rate limiting.
 *
 * One process, one map. This is honest for a single instance and a documented
 * limitation for horizontal scale: set REDIS_URL to use the Redis-backed limiter
 * in production. The interface is the same either way.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastPrune = 0;

export type LimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function rateLimit(key: string, max: number, windowMs: number): LimitResult {
  const now = Date.now();
  if (buckets.size > 5_000 && now - lastPrune > 60_000) {
    pruneRateLimits();
    lastPrune = now;
  }
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: max - 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }
  existing.count += 1;
  const allowed = existing.count <= max;
  return {
    allowed,
    remaining: Math.max(0, max - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/** Housekeeping so the map cannot grow without bound in a long-lived process. */
export function pruneRateLimits(): void {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function rateLimitHeaders(result: LimitResult): Record<string, string> {
  return {
    "x-ratelimit-remaining": String(result.remaining),
    "retry-after": String(result.retryAfterSeconds),
  };
}
