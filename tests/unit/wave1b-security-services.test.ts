import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { isSessionTokenRevoked, parseJwtClaims } from "@/lib/auth/jwt";
import { PRIVILEGED_MFA_ROLE_CODES, roleRequiresMfa } from "@/lib/permissions/definitions";
import {
  checkDistributedRateLimit,
  extractTrustedClientIp,
  type RateLimitStore,
} from "@/lib/security/rate-limit";

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

describe("Wave 1B — Application Security Hardening Unit Tests", () => {
  describe("DEF-003: JWT `iat` extraction and revocation comparison", () => {
    it("extracts iat, sub, and aal from a valid JWT", () => {
      const token = makeFakeJwt({ sub: "user-123", iat: 1700000000, aal: "aal2" });
      const claims = parseJwtClaims(token);
      expect(claims.sub).toBe("user-123");
      expect(claims.iatSeconds).toBe(1700000000);
      expect(claims.iatMs).toBe(1700000000000);
      expect(claims.aal).toBe("aal2");
    });

    it("fails closed on malformed or missing tokens", () => {
      expect(parseJwtClaims(null)).toEqual({ sub: null, iatSeconds: null, iatMs: null, aal: "aal1" });
      expect(parseJwtClaims("not-a-jwt")).toEqual({ sub: null, iatSeconds: null, iatMs: null, aal: "aal1" });
    });

    it("marks tokens issued before sessions_valid_after as revoked while accepting newer tokens", () => {
      const cutoff = "2026-11-29T12:00:00.000Z";
      const cutoffMs = Date.parse(cutoff);

      expect(isSessionTokenRevoked(cutoffMs - 5000, cutoff)).toBe(true);
      expect(isSessionTokenRevoked(null, cutoff)).toBe(true); // missing iat fails closed
      expect(isSessionTokenRevoked(cutoffMs, cutoff)).toBe(false);
      expect(isSessionTokenRevoked(cutoffMs + 5000, cutoff)).toBe(false);
      // Epoch default does not revoke sessions
      expect(isSessionTokenRevoked(1700000000000, "1970-01-01T00:00:00.000Z")).toBe(false);
    });
  });

  describe("AD-03: Approved privileged MFA roles", () => {
    it("enforces MFA on the exact 6 approved roles and not operational roles", () => {
      expect([...PRIVILEGED_MFA_ROLE_CODES].sort()).toEqual([
        "finance_manager",
        "general_manager",
        "managing_director",
        "super_administrator",
        "system_administrator",
        "treasury_officer",
      ]);
      expect(roleRequiresMfa("super_administrator")).toBe(true);
      expect(roleRequiresMfa("treasury_officer")).toBe(true);
      expect(roleRequiresMfa("factory_operator")).toBe(false);
      expect(roleRequiresMfa("storekeeper")).toBe(false);
      expect(roleRequiresMfa("auditor")).toBe(false);
    });
  });

  describe("DEF-018: All 6 Phase 0/1 read services enforce internal requirePermission()", () => {
    const guardedServices: Array<[string, string[]]> = [
      ["services/departments/get-departments.ts", ["employees.department.view"]],
      ["services/employees/get-employees.ts", ["employees.employee.view"]],
      ["services/users/get-users.ts", ["access.accounts.view"]],
      ["services/roles/get-roles.ts", ["access.roles.view"]],
      ["services/permissions/get-permissions.ts", ["access.permissions.view"]],
      ["services/audit/get-audit-events.ts", ["governance.audit.view", "governance.audit.export"]],
    ];

    for (const [relPath, perms] of guardedServices) {
      it(`${relPath} enforces requirePermission on every exported async function`, () => {
        const src = readFileSync(join(process.cwd(), relPath), "utf8");
        const exportedFns = Array.from(src.matchAll(/export async function (\w+)/g)).map((m) => m[1]);
        expect(exportedFns.length).toBeGreaterThan(0);
        for (const perm of perms) {
          expect(src).toContain(`requirePermission("${perm}")`);
        }
        // Every exported function body must contain a requirePermission call before its first Supabase call
        const sections = src.split(/export async function /).slice(1);
        for (const section of sections) {
          const permIdx = section.indexOf("requirePermission(");
          const dbIdx = section.indexOf("createSupabaseServerClient");
          expect(permIdx).toBeGreaterThan(-1);
          expect(permIdx).toBeLessThan(dbIdx);
        }
      });
    }
  });

  describe("DEF-012: Distributed rate-limit abstraction & trusted client IP extraction", () => {
    it("delegates to the injected distributed store and falls back cleanly on store error", async () => {
      const store: RateLimitStore = {
        check: async () => ({ allowed: false, retryAfterSeconds: 42 }),
      };
      const blocked = await checkDistributedRateLimit("k1", { limit: 5, windowMs: 60000, store });
      expect(blocked).toEqual({ allowed: false, retryAfterSeconds: 42 });

      const brokenStore: RateLimitStore = {
        check: async () => {
          throw new Error("redis down");
        },
      };
      const fallback = await checkDistributedRateLimit("k-fallback", {
        limit: 5,
        windowMs: 60000,
        store: brokenStore,
      });
      expect(fallback.allowed).toBe(true);
    });

    it("ignores attacker-spoofed leftmost X-Forwarded-For entries", () => {
      const headers = new Headers({
        "x-forwarded-for": "1.2.3.4, 198.51.100.77",
      });
      expect(extractTrustedClientIp(headers)).toBe("198.51.100.77");

      const vercelHeaders = new Headers({
        "x-forwarded-for": "1.2.3.4",
        "x-vercel-forwarded-for": "203.0.113.9",
      });
      expect(extractTrustedClientIp(vercelHeaders)).toBe("203.0.113.9");
    });
  });

  describe("DEF-011: Security headers & production fail-closed proxy", () => {
    it("declares Content-Security-Policy and Strict-Transport-Security in next.config.ts", () => {
      const cfg = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");
      expect(cfg).toContain("Content-Security-Policy");
      expect(cfg).toContain("frame-ancestors 'none'");
      expect(cfg).toContain("Strict-Transport-Security");
    });

    it("fails closed in production in proxy.ts when env vars are missing", () => {
      const proxySrc = readFileSync(join(process.cwd(), "proxy.ts"), "utf8");
      expect(proxySrc).toContain('process.env.NODE_ENV === "production"');
      expect(proxySrc).toContain("status: 503");
    });
  });
});
