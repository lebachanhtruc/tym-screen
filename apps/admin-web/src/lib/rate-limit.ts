/**
 * Lightweight in-memory sliding-window rate limiter for auth and device registration endpoints.
 * Bounds memory usage by capping tracked keys and pruning expired windows automatically.
 */

interface WindowBucket {
  timestamps: number[];
}

const MAX_BUCKETS = 5000;
const buckets = new Map<string, WindowBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  return 'unknown';
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now()
): RateLimitResult {
  // Periodic pruning if map grows large
  if (buckets.size > MAX_BUCKETS) {
    const cutoffGlobal = nowMs - windowMs;
    for (const [k, b] of buckets.entries()) {
      const fresh = b.timestamps.filter((t) => t > cutoffGlobal);
      if (fresh.length === 0) buckets.delete(k);
      else b.timestamps = fresh;
    }
    // Hard eviction of oldest entries if still above cap
    while (buckets.size > MAX_BUCKETS) {
      const firstKey = buckets.keys().next().value;
      if (!firstKey) break;
      buckets.delete(firstKey);
    }
  }

  const cutoff = nowMs - windowMs;
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? nowMs;
    const retryAfterMs = Math.max(1000, oldest + windowMs - nowMs);
    buckets.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.ceil(retryAfterMs / 1000),
    };
  }

  bucket.timestamps.push(nowMs);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}

export function clearRateLimitKey(key: string): void {
  buckets.delete(key);
}

export function resetRateLimitStore(): void {
  buckets.clear();
}
