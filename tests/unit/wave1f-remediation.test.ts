import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { sanitizeInternalRedirectPath } from "@/lib/auth/redirect";
import { buildSafeIlikePattern, sanitizePostgrestSearchTerm } from "@/lib/validation/search";

describe("Wave 1F — Application Security Remediation Regression Suite", () => {
  const root = process.cwd();

  it("W1E-002 [P1]: signInAction preserves AAL1 session and redirects to MFA setup/verify on mfa_required", () => {
    const src = readFileSync(join(root, "app/(auth)/actions.ts"), "utf8");
    expect(src).toContain('if (resolution.reason === "mfa_required")');
    expect(src).toContain('"/auth/mfa-setup"');
    expect(src).toContain('"/auth/mfa-verify"');
    // Verify mfa_required redirect occurs BEFORE supabase.auth.signOut()
    const mfaIdx = src.indexOf('resolution.reason === "mfa_required"');
    const signOutIdx = src.indexOf("await supabase.auth.signOut();");
    expect(mfaIdx).toBeGreaterThan(-1);
    expect(signOutIdx).toBeGreaterThan(mfaIdx);
  });

  it("W1E-005 [P1]: revokeAccountSessions invokes real admin_revoke_user_sessions RPC and ban-cycle fallback (no no-op)", () => {
    const src = readFileSync(join(root, "services/accounts/manage-account.ts"), "utf8");
    expect(src).toContain('"admin_revoke_user_sessions"');
    expect(src).toContain('admin.auth.admin.updateUserById(payload.userId, { ban_duration: "1s" })');
    expect(src).toContain('admin.auth.admin.updateUserById(payload.userId, { ban_duration: "none" })');
    expect(src).not.toContain("gotrueSignOutAttempted = true;\n    }");
  });

  it("W1E-006 [P1]: auth actions wire distributed PostgreSQL rate limiter and extractTrustedClientIp", () => {
    const src = readFileSync(join(root, "app/(auth)/actions.ts"), "utf8");
    expect(src).toContain("extractTrustedClientIp");
    expect(src).toContain("checkDistributedRateLimit");
    expect(src).toContain("createPostgresRateLimitStore");
    expect(src).not.toContain('forwardedFor?.split(",")[0]');
    expect(src).not.toContain("import { checkRateLimit }");
  });

  it("W1E-008 [P2]: /api/auth/mfa-audit verifies genuine Supabase AAL2 before writing compliance audit events", () => {
    const src = readFileSync(join(root, "app/api/auth/mfa-audit/route.ts"), "utf8");
    expect(src).toContain("getAuthenticatorAssuranceLevel");
    expect(src).toContain('aalData?.currentLevel !== "aal2"');
    expect(src).toContain("status: 403");
  });

  it("W1E-009 [P2]: storage service supports ENTITY-scoped downloads, staff-records UUID prefix, and metadata registration", () => {
    const src = readFileSync(join(root, "services/documents/storage.ts"), "utf8");
    expect(src).toContain('.from("documents")');
    expect(src).toContain("UUID_PREFIX_RE");
    expect(src).toContain("export async function registerDocumentMetadata");
  });

  it("W1E-010 [P2]: sanitizePostgrestSearchTerm strips PostgREST filter/logic delimiters safely", () => {
    expect(sanitizePostgrestSearchTerm("maize,id.eq.1)or(name.ilike.%*")).toBe("maizeideq1ornameilike");
    expect(buildSafeIlikePattern("(),.%_")).toBeNull();
    expect(buildSafeIlikePattern("  Soybean (Grade A)  ")).toBe("%Soybean Grade A%");

    const routeSrc = readFileSync(join(root, "app/api/search/route.ts"), "utf8");
    expect(routeSrc).toContain("buildSafeIlikePattern");
  });

  it("W1E-012 [P3]: sanitizeInternalRedirectPath rejects protocol-relative and external open redirects", () => {
    expect(sanitizeInternalRedirectPath("//evil.com/phish")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("/dashboard\r\nSet-Cookie: x=1")).toBe("/dashboard");
    expect(sanitizeInternalRedirectPath("/management?tab=approvals")).toBe("/management?tab=approvals");

    for (const file of [
      "app/(auth)/auth/mfa-setup/page.tsx",
      "app/(auth)/auth/mfa-verify/page.tsx",
      "components/auth/mfa-setup-form.tsx",
      "components/auth/mfa-verify-form.tsx",
    ]) {
      const src = readFileSync(join(root, file), "utf8");
      expect(src).toContain("sanitizeInternalRedirectPath");
    }
  });
});
