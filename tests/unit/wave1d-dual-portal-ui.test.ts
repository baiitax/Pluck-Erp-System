import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PORTAL_DEFINITIONS, resolveDefaultPortalPath } from "@/config/portals.config";
import type { PermissionCode } from "@/lib/permissions/definitions";

function walkSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (["node_modules", ".next", ".git", "coverage"].includes(entry)) continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walkSourceFiles(full, acc);
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      acc.push(full);
    }
  }
  return acc;
}

describe("Wave 1D — Dual-Portal Foundation, react-icons Migration, Theme & Live UI", () => {
  const root = process.cwd();

  it("removes lucide-react completely from package.json and all TypeScript source files", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["lucide-react"]).toBeUndefined();
    expect(pkg.devDependencies?.["lucide-react"]).toBeUndefined();
    expect(pkg.dependencies?.["react-icons"]).toBeDefined();

    const files = walkSourceFiles(root);
    const offenders = files.filter((f) => {
      if (f.endsWith("wave1d-dual-portal-ui.test.ts")) return false;
      const src = readFileSync(f, "utf8");
      return /from\s+["']lucide-react["']/.test(src);
    });
    expect(offenders).toEqual([]);
  });

  it("enforces an ESLint no-restricted-imports ban on lucide-react", () => {
    const eslintCfg = readFileSync(join(root, "eslint.config.mjs"), "utf8");
    expect(eslintCfg).toContain("no-restricted-imports");
    expect(eslintCfg).toContain("lucide-react");
  });

  it("defines Management (176 mapped) & Operations (56 mapped) dual portals with honest route classification", () => {
    expect(PORTAL_DEFINITIONS.management.legacyMappedPageCount).toBe(176);
    expect(PORTAL_DEFINITIONS.operations.legacyMappedPageCount).toBe(56);
    expect(PORTAL_DEFINITIONS.management.basePath).toBe("/management");
    expect(PORTAL_DEFINITIONS.operations.basePath).toBe("/operations");

    expect(resolveDefaultPortalPath(new Set<PermissionCode>(["portal.management.view"]))).toBe("/management");
    expect(resolveDefaultPortalPath(new Set<PermissionCode>(["portal.operations.view"]))).toBe("/operations");
    expect(resolveDefaultPortalPath(new Set<PermissionCode>())).toBe("/dashboard");

    // Verify server-side portal layouts enforce exact portal permissions
    const mgmtLayout = readFileSync(join(root, "app/(dashboard)/management/layout.tsx"), "utf8");
    const opsLayout = readFileSync(join(root, "app/(dashboard)/operations/layout.tsx"), "utf8");
    expect(mgmtLayout).toContain('principal.permissions.has("portal.management.view")');
    expect(opsLayout).toContain('principal.permissions.has("portal.operations.view")');
  });

  it("defines Light and Dark theme tokens in globals.css and hydration-safe bootstrap in layout.tsx", () => {
    const css = readFileSync(join(root, "app/globals.css"), "utf8");
    const layout = readFileSync(join(root, "app/layout.tsx"), "utf8");
    expect(css).toContain(".dark {");
    expect(css).toContain("@custom-variant dark");
    expect(layout).toContain("suppressHydrationWarning");
    expect(layout).toContain("pluck-erp-theme");
  });

  it("replaces placeholder notifications and search with live RLS-respecting implementations", () => {
    const notifPage = readFileSync(join(root, "app/(dashboard)/notifications/page.tsx"), "utf8");
    expect(notifPage).not.toContain("ModulePlaceholder");
    expect(notifPage).toContain("getMyNotifications");

    const searchApi = readFileSync(join(root, "app/api/search/route.ts"), "utf8");
    expect(searchApi).toContain("resolveCurrentPrincipal");
    expect(searchApi).toContain("createSupabaseServerClient");

    const header = readFileSync(join(root, "components/layout/app-header.tsx"), "utf8");
    expect(header).toContain("GlobalSearch");
    expect(header).toContain("PortalSwitcher");
    expect(header).toContain("ThemeToggle");
    expect(header).not.toContain("available in a later phase");
  });
});
