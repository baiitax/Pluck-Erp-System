import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

import { sanitizeInternalRedirectPath } from "@/lib/auth/redirect";
import { checkDistributedRateLimit, extractTrustedClientIp, type RateLimitStore } from "@/lib/security/rate-limit";
import { clampSignedUrlTtl, isSafeStorageObjectPath, validateUploadMetadata } from "@/lib/storage/buckets";
import { buildSafeIlikePattern, sanitizePostgrestSearchTerm } from "@/lib/validation/search";

describe("Wave 1G — Independent Unit Security & Boundary Acceptance", () => {
  it("A6: extractTrustedClientIp resists X-Forwarded-For spoofing and checkDistributedRateLimit shares counters across instances", async () => {
    // Attacker prepends spoofed leftmost IP to X-Forwarded-For
    const spoofedHeaders = new Headers({
      "x-forwarded-for": "1.2.3.4, 5.6.7.8, 198.51.100.42",
    });
    expect(extractTrustedClientIp(spoofedHeaders)).toBe("198.51.100.42");

    // Platform-verified headers take precedence over X-Forwarded-For
    const vercelHeaders = new Headers({
      "x-forwarded-for": "1.2.3.4",
      "x-vercel-forwarded-for": "203.0.113.10",
    });
    expect(extractTrustedClientIp(vercelHeaders)).toBe("203.0.113.10");

    const cfHeaders = new Headers({
      "x-forwarded-for": "1.2.3.4",
      "cf-connecting-ip": "203.0.113.20",
    });
    expect(extractTrustedClientIp(cfHeaders)).toBe("203.0.113.20");

    const missingHeaders = new Headers();
    expect(extractTrustedClientIp(missingHeaders)).toBe("unknown");

    // Shared distributed store simulates two independent serverless instances
    const counts = new Map<string, number>();
    const sharedStore: RateLimitStore = {
      async check(key, opts) {
        const next = (counts.get(key) ?? 0) + 1;
        counts.set(key, next);
        return next > opts.limit
          ? { allowed: false, retryAfterSeconds: 60 }
          : { allowed: true, retryAfterSeconds: 0 };
      },
    };

    const r1 = await checkDistributedRateLimit("login:198.51.100.42:u@t.com", { limit: 2, windowMs: 60_000, store: sharedStore });
    const r2 = await checkDistributedRateLimit("login:198.51.100.42:u@t.com", { limit: 2, windowMs: 60_000, store: sharedStore });
    const r3 = await checkDistributedRateLimit("login:198.51.100.42:u@t.com", { limit: 2, windowMs: 60_000, store: sharedStore });
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
  });

  it("A8: search sanitizer strips PostgREST injection metacharacters across adversarial inputs", () => {
    const cases = [
      { input: "a),id.eq.1,first_name.ilike.(%", expectedNoMeta: true },
      { input: "foo,bar(baz).qux*%_\\'\"\r\n\t\0", expectedNoMeta: true },
      { input: "   ", expectedPattern: null },
      { input: "()", expectedPattern: null },
      { input: "Kano Maize 🌽", expectedPattern: "%Kano Maize 🌽%" },
      { input: "x".repeat(500), expectedNoMeta: true },
    ];

    for (const c of cases) {
      const cleaned = sanitizePostgrestSearchTerm(c.input);
      expect(cleaned).not.toMatch(/[%_,().*\\"'\r\n\t\0]/);
      const pattern = buildSafeIlikePattern(c.input);
      if ("expectedPattern" in c) {
        expect(pattern).toBe(c.expectedPattern);
      } else if (c.expectedNoMeta && pattern) {
        // Only leading and trailing % wildcards allowed
        expect(pattern.slice(1, -1)).not.toMatch(/[%_,().*\\"'\r\n\t\0]/);
      }
    }
  });

  it("A8: redirect sanitizer accepts internal ERP paths and blocks open redirects", () => {
    expect(sanitizeInternalRedirectPath("/management")).toBe("/management");
    expect(sanitizeInternalRedirectPath("/operations")).toBe("/operations");
    expect(sanitizeInternalRedirectPath("/auth/mfa-verify")).toBe("/auth/mfa-verify");

    const malicious = [
      "//evil.com",
      "///evil.com",
      "https://evil.com",
      "http://evil.com/login",
      "javascript:alert(1)",
      "/\\evil.com",
      "/foo\\bar",
      "/dashboard\r\nSet-Cookie: pwn=1",
      "",
      "   ",
    ];

    for (const bad of malicious) {
      expect(sanitizeInternalRedirectPath(bad, "/dashboard")).toBe("/dashboard");
    }
  });

  it("C4: storage bucket contracts reject traversal, null bytes, unknown buckets, invalid MIME, and oversize uploads", () => {
    expect(isSafeStorageObjectPath("550e8400-e29b-41d4-a716-446655440000/contract.pdf")).toBe(true);
    expect(isSafeStorageObjectPath("../etc/passwd")).toBe(false);
    expect(isSafeStorageObjectPath("a/../b.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("/leading-slash.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("a\\b.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("a\0b.pdf")).toBe(false);

    expect(
      validateUploadMetadata({
        bucket: "public-bucket",
        objectPath: "x.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
      }).ok,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        bucket: "staff-records",
        objectPath: "550e8400-e29b-41d4-a716-446655440000/shell.exe",
        mimeType: "application/x-msdownload",
        sizeBytes: 100,
      }).ok,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        bucket: "staff-records",
        objectPath: "550e8400-e29b-41d4-a716-446655440000/huge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 11 * 1024 * 1024,
      }).ok,
    ).toBe(false);

    expect(clampSignedUrlTtl(99999)).toBe(300);
    expect(clampSignedUrlTtl(5)).toBe(30);
  });

  it("D2 (Static Guard Check): Management and Operations portal layouts enforce distinct server-side permissions and 0085 separates operational vs finance roles", () => {
    const mgmtLayout = fs.readFileSync(
      path.resolve(process.cwd(), "app/(dashboard)/management/layout.tsx"),
      "utf8",
    );
    const opsLayout = fs.readFileSync(
      path.resolve(process.cwd(), "app/(dashboard)/operations/layout.tsx"),
      "utf8",
    );
    const seed0085 = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/0085_seed_wave1_permissions_and_grants.sql"),
      "utf8",
    );

    expect(mgmtLayout).toContain('requireActiveProfile()');
    expect(mgmtLayout).toContain('portal.management.view');
    expect(opsLayout).toContain('requireActiveProfile()');
    expect(opsLayout).toContain('portal.operations.view');

    // Verify factory_operator does NOT receive portal.management.view
    const opBlock = seed0085.slice(
      seed0085.indexOf("'factory_operator'"),
      seed0085.indexOf("'factory_supervisor'"),
    );
    expect(opBlock).toContain("portal.operations.view");
    expect(opBlock).not.toContain("portal.management.view");

    // Verify finance_officer does NOT receive portal.operations.view
    const finBlock = seed0085.slice(
      seed0085.indexOf("'finance_officer'"),
      seed0085.indexOf("'treasury_officer'"),
    );
    expect(finBlock).toContain("portal.management.view");
    expect(finBlock).not.toContain("portal.operations.view");
  });
});
