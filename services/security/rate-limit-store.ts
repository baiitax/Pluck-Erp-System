import "server-only";

import { isEnvironmentConfigured } from "@/lib/env";
import type { RateLimitResult, RateLimitStore } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Distributed PostgreSQL-backed RateLimitStore invoking `public.check_rate_limit`
 * (`0084_wave1b_security_hardening.sql`) via `service_role` (W1E-006 / DEF-012).
 *
 * Returns `null` when admin credentials are not configured (e.g. unit tests / local mockless dev),
 * allowing `checkDistributedRateLimit()` to fall back cleanly to the in-process limiter.
 */
export function createPostgresRateLimitStore(): RateLimitStore | null {
  if (!isEnvironmentConfigured()) return null;

  return {
    async check(key: string, options: { limit: number; windowMs: number }): Promise<RateLimitResult> {
      const admin = createSupabaseAdminClient();
      const windowSeconds = Math.max(1, Math.ceil(options.windowMs / 1000));
      const { data, error } = await (admin as unknown as {
        rpc: (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{
          data: Array<{ allowed: boolean; retry_after_seconds: number }> | { allowed: boolean; retry_after_seconds: number } | null;
          error: { message: string } | null;
        }>;
      }).rpc("check_rate_limit", {
        p_key: key,
        p_limit: options.limit,
        p_window_seconds: windowSeconds,
      });

      if (error || !data) {
        throw new Error(error?.message ?? "Distributed rate limit RPC returned no result");
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        throw new Error("Distributed rate limit RPC returned empty rowset");
      }

      return {
        allowed: Boolean(row.allowed),
        retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
      };
    },
  };
}
