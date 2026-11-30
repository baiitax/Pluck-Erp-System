/**
 * Rate limiter for sensitive endpoints (login, password reset, MFA challenge).
 *
 * Wave 1B (DEF-012):
 *  - Preserves synchronous in-process `checkRateLimit()` for unit tests and local fallback.
 *  - Adds `checkDistributedRateLimit()` backed by PostgreSQL `public.check_rate_limit`
 *    (migration `0084_wave1b_security_hardening.sql`) when a shared store is injected or
 *    Supabase service-role client is configured, eliminating single-instance bypass on serverless.
 *  - Adds `extractTrustedClientIp()` which avoids trusting attacker-controlled leftmost
 *    `X-Forwarded-For` hops.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

export interface RateLimitStore {
  check(key: string, options: { limit: number; windowMs: number }): Promise<RateLimitResult>;
}

export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number; now?: number },
): RateLimitResult {
  const now = options.now ?? Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= options.limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Durable distributed rate-limit check. Uses an explicit `RateLimitStore` (such as PostgreSQL
 * `public.check_rate_limit` RPC) when available, falling back to the local process bucket.
 */
export async function checkDistributedRateLimit(
  key: string,
  options: { limit: number; windowMs: number; store?: RateLimitStore | null },
): Promise<RateLimitResult> {
  if (options.store) {
    try {
      return await options.store.check(key, {
        limit: options.limit,
        windowMs: options.windowMs,
      });
    } catch (error) {
      console.error("[pluck-erp] distributed rate limit store failed; falling back to local limiter", error);
    }
  }
  return checkRateLimit(key, options);
}

/**
 * Extracts a client IP for rate-limit keying without trusting spoofed leftmost X-Forwarded-For entries.
 * Prefers platform-verified headers (`x-vercel-forwarded-for`, `cf-connecting-ip`, `x-real-ip`),
 * falling back to the rightmost proxy-appended `x-forwarded-for` entry.
 */
export function extractTrustedClientIp(headerGetter: { get(name: string): string | null }): string {
  const vercelIp = headerGetter.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;

  const cfIp = headerGetter.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const realIp = headerGetter.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const xff = headerGetter.get("x-forwarded-for");
  if (xff) {
    const hops = xff
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1]!;
  }

  return "unknown";
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/** Test helper — clears all buckets. */
export function clearAllRateLimits(): void {
  buckets.clear();
}
