# Wave 1G — Consolidated Defect & Blocker Register

**Date:** 2026-11-29 (Africa/Lagos)  
**Policy:** Verification-only engagement — **zero defects silently patched**.

---

## 1. New Independent Wave 1G Findings (`W1G-001`–`W1G-007`)

| ID | Severity | Area | File & Line | Summary | Verification Status |
|---|---|---|---|---|---|
| **W1G-001** | **P2** | Track A / `SECURITY DEFINER` | `supabase/migrations/0060_inventory_restrictions_handoff.sql:385–578` | `public.inventory_consume_goods_receipt` & `inventory_consume_pending_receipts` lack internal caller permission / `is_active_principal()` check; callable by deactivated/unprivileged `authenticated` users. | **CONFIRMED** (live PGlite) |
| **W1G-002** | **P2** | Track A4 / RLS Residual | `supabase/migrations/0024_phase_1_rls_policies.sql:56–63` | `public.profiles.profiles_select` retains raw `id = auth.uid()` disjunct (allowing terminated/revoked JWTs to `SELECT` own profile row; Wave 1F claim of `0` raw `auth.uid()` policies was inaccurate). | **CONFIRMED** (live PGlite) |
| **W1G-003** | **P2** | Track A2 / `SECURITY DEFINER` | `0084:92–107, 735–740` & numbering migrations | `private.next_*_reference()` / `next_employee_number()` callable by deactivated users (sequence burn); `private.user_requires_mfa(uuid)` allows cross-user privileged-role enumeration. | **CONFIRMED** (live PGlite) |
| **W1G-004** | **P3** | Track A8 / Redirect | `app/auth/callback/route.ts:13`, `lib/auth/redirect.ts:5–12` | `callback/route.ts` does not use `sanitizeInternalRedirectPath()`; `redirect.ts` does not reject `/%2f/...` or `/%5c/...` encoded patterns. | **CONFIRMED** (source review) |
| **W1G-005** | **P3** | Audit Telemetry | `app/api/audit-logs/export/route.ts:68` | Logs leftmost `x-forwarded-for` instead of `extractTrustedClientIp()`. | **CONFIRMED** (source review) |
| **W1G-006** | **P3** | Track C4 / Storage RLS | `0086:220–228`, `0088:652–667` | `storage.objects` insert/update policies do not enforce `<uuid>/<filename>` on `staff-records` at DB layer (app layer only). | **CONFIRMED** (source review) |
| **W1G-007** | **P2** | Tracks B, C, D Harnesses | `scripts/wave1f/*`, `tests/e2e/wave1f-dual-portal.spec.ts` | Wave 1F runtime scripts cover a subset of Wave 1G Tracks B/C/D acceptance scenarios (1/6 MFA roles, no 2-entity Storage test, 1/6 E2E identities). | **CONFIRMED** (source review) |

---

## 2. Prior Wave 1E Defects (`W1E-001`–`W1E-013`) — Wave 1G Re-Audit Status

| ID | Severity | Wave 1G Independent Re-Audit Status |
|---|---|---|
| **W1E-001** | **P0** | **NOT REPRODUCED (Remediated in PGlite; real PG pending)** |
| **W1E-002** | **P1** | **NOT REPRODUCED IN CODE/PGlite; LIVE GOTRUE `BLOCKED`** |
| **W1E-003** | **P1** | **NOT REPRODUCED FOR 5 REPORTED POLICIES (see P2 residual `W1G-002` on `profiles_select`)** |
| **W1E-005** | **P1** | **NOT REPRODUCED IN CODE/PGlite; LIVE GOTRUE REFRESH-TOKEN TEST `BLOCKED`** |
| **W1E-006** | **P1** | **NOT REPRODUCED IN CODE/UNIT/PGlite; LIVE MULTI-INSTANCE PG `BLOCKED`** |
| **W1E-004, W1E-007, W1E-008, W1E-010, W1E-011, W1E-013** | **P2 / INFO** | **NOT REPRODUCED (Verified remediated locally)** |
| **W1E-009** | **P2** | **NOT REPRODUCED IN CODE/PGlite; LIVE STORAGE `BLOCKED` (see P3 `W1G-006`)** |
| **W1E-012** | **P3** | **NOT REPRODUCED ON MFA ROUTES (see P3 `W1G-004` on `/auth/callback`)** |

---

## 3. Infrastructure & Governance Blockers

| Blocker ID | Affected Track(s) | Description | Resolution Path |
|---|---|---|---|
| **BLK-1G-001** | Track A (Real PG), Track B (GoTrue), Track C (Storage), Track D (Auth E2E) | Docker Engine, Docker Compose, Supabase CLI, and PostgreSQL server/client are not installed in this sandbox (`1.9 GiB` RAM, `0 B` swap); global system installation is prohibited without authorization. | Execute on a Docker + Supabase CLI workstation (`>= 8 GiB` RAM) via `supabase start && supabase db reset`. |
| **BLK-1G-002** | Track D (Playwright E2E) | Chromium browser binary absent (`~/.cache/ms-playwright` missing) and no real local Supabase Auth runtime available (mocked auth prohibited). | Run `npx playwright install chromium` alongside local `supabase start` and `npm run dev`. |
| **Q-01** | Owner Governance | Legacy repo privacy & credential rotation remain strictly Owner-controlled. | Untouched; awaiting owner evidence. |
| **Q-02..Q-15, AD-02, AD-04, DISC-01..10** | Wave 2+ Governance | Unresolved business, accounting, inventory, migration, and architectural decisions. | Strictly untouched and unresolved. |
