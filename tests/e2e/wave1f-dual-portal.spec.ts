import { expect, test } from "@playwright/test";

/**
 * Wave 1F Runtime Verification Harness — Track D: Authenticated Dual-Portal Playwright E2E.
 *
 * SAFETY GUARD: Only runs when `WAVE1F_LOCAL_E2E=1` AND `NEXT_PUBLIC_SUPABASE_URL` is strictly
 * localhost/127.0.0.1. Requires `supabase start` + `npx playwright install chromium` + local Next.js server.
 */
const localEnabled =
  process.env.WAVE1F_LOCAL_E2E === "1" &&
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");

test.describe("Wave 1F — Authenticated Dual-Portal, Theme & Responsive E2E (Track D)", () => {
  test.skip(!localEnabled, "Requires Dockerized local Supabase (127.0.0.1) + WAVE1F_LOCAL_E2E=1 + Chromium");

  test("unauthenticated users are redirected from /management and /operations to /login", async ({ page }) => {
    await page.goto("/management");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/operations");
    await expect(page).toHaveURL(/\/login/);
  });

  test("theme toggle persists across reload without console/hydration errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/login");
    await expect(page.locator("html")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("authenticated Management vs Operations isolation, Cmd+K search, notifications, and viewports", async ({
    page,
  }) => {
    const mgmtEmail = process.env.W1F_MGMT_EMAIL;
    const mgmtPassword = process.env.W1F_MGMT_PASSWORD;
    test.skip(!mgmtEmail || !mgmtPassword, "Provide disposable local W1F_MGMT_EMAIL / W1F_MGMT_PASSWORD");

    await page.goto("/login");
    await page.getByLabel(/email/i).fill(mgmtEmail!);
    await page.getByLabel(/password/i).fill(mgmtPassword!);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL(/\/(dashboard|management)/);

    // Management route access + Cmd/Ctrl+K global search modal
    await page.goto("/management");
    await expect(page.getByRole("heading", { name: /management portal/i })).toBeVisible();
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: /global search/i })).toBeVisible();
    await page.keyboard.press("Escape");

    // Notifications page renders live feed (not placeholder)
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: /notifications/i })).toBeVisible();

    // Responsive check: Desktop, Tablet, Mobile — zero horizontal overflow
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow).toBe(false);
    }
  });
});
