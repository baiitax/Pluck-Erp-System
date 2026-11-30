# Wave 1E — Independent Code & Migration Review

**Date:** 2026-11-29 (Africa/Lagos)  
**Scope:** Independent adversarial line-by-line inspection of all 16 priority areas defined in Section 9 (NO application files or migrations modified).

---

## 1. Confirmed Findings (Sorted by Severity)

### W1E-001 — **P0 (CRITICAL)** — Privilege Escalation via `GRANT EXECUTE` on `private.seed_role_permissions` to `authenticated`
- **File & Line:** `supabase/migrations/0084_wave1b_security_hardening.sql:713–742`
- **Status:** **CONFIRMED** (live-proven in PGlite `wave1e-independent-verification.test.ts`) | **In Wave 1 Scope:** YES (`DEF-012` / `SECURITY DEFINER` hardening)
- **Evidence:** Lines 735–740 iterate over every non-trigger `SECURITY DEFINER` function in `public` and `private` and execute `GRANT EXECUTE ON FUNCTION ... TO authenticated`, excluding only `check_rate_limit`, `install_master_triggers`, and `install_procurement_triggers`. Because `authenticated` holds `USAGE` on schema `private`, this explicitly grants `authenticated` execute permission on `private.seed_role_permissions(text, text[])` (a migration-only `SECURITY DEFINER` function with zero internal authorization check).
- **Expected Behavior:** Only `service_role` / migration owner may execute `private.seed_role_permissions`, `private.notify_permission_holders`, `private.recalculate_production_batch_totals`, and internal migration helpers; `authenticated` must receive `EXECUTE` ONLY on an explicit allowlist of safe RLS helpers and internally authorized RPCs.
- **Observed Behavior:** A low-privilege `factory_operator` ran `SELECT private.seed_role_permissions('factory_operator', array['access.roles.assign']::text[])` with zero error and immediately escalated to `private.has_permission('access.roles.assign') = true`.

---

### W1E-002 — **P1 (MAJOR)** — Privileged MFA Login Flow Deadlock (`roles_select` RLS + `signInAction` Immediate Sign-Out)
- **File & Line:** `supabase/migrations/0024_phase_1_rls_policies.sql:94–96`, `supabase/migrations/0084_wave1b_security_hardening.sql:133–136`, `services/auth/resolve-principal.ts:116–205`, `app/(auth)/actions.ts:69–74`
- **Status:** **CONFIRMED** (live-proven in PGlite `wave1e-independent-verification.test.ts` + source trace) | **In Wave 1 Scope:** YES (`AD-03`)
- **Evidence:**
  1. When any of the 6 privileged roles signs in with password (`aal = 'aal1'`), `loadRoleAssignments()` queries `public.roles`. Because `roles_select` enforces `private.is_active_profile()` → `private.current_profile_id()`, which rejects `aal1` for `requires_mfa = true` users, `public.roles` returns **0 rows**! Consequently `activeRoles = []`, `requiresMfa = false`, and `resolveCurrentPrincipal()` returns `status: "authenticated"` with **zero permissions** instead of `reason: "mfa_required"`.
  2. Even if `resolveCurrentPrincipal()` returned `reason: "mfa_required"`, `app/(auth)/actions.ts:69–74` (`signInAction`) executes `await supabase.auth.signOut()` on EVERY `resolution.status !== "authenticated"` instead of redirecting to `/auth/mfa-setup` or `/auth/mfa-verify`.
- **Expected Behavior:** At `aal1`, privileged users must still resolve `requiresMfa = true` (e.g., via a dedicated self-only `private.user_requires_mfa(auth.uid())` RPC or narrow self-role visibility), `resolveCurrentPrincipal()` must return `reason: "mfa_required"`, and `signInAction()` must redirect to `/auth/mfa-setup` or `/auth/mfa-verify` **without** signing out the `aal1` session.
- **Observed Behavior:** Privileged MFA enrollment/verification redirect is unreachable during normal password login.

---

### W1E-003 — **P1 (MAJOR)** — Revoked / Terminated / AAL1-Privileged Users Retain RLS Access on Raw `auth.uid()` Policies
- **File & Line:** `supabase/migrations/0024_phase_1_rls_policies.sql:56–69, 139–141, 156–158`, `supabase/migrations/0050_procurement_rls.sql:507–514`
- **Status:** **CONFIRMED** (live-proven in PGlite `wave1e-independent-verification.test.ts`) | **In Wave 1 Scope:** YES (`DEF-003`, `DEF-004`, `DEF-014`)
- **Evidence:** `notifications_select`, `notifications_update`, `profiles_update_self`, `account_activity_select`, and `approval_limits_select` use raw `= auth.uid()` without `private.is_active_principal()`.
- **Expected Behavior:** Revoked-session and terminated employees must be blocked at PostgreSQL RLS from reading or mutating `public.notifications`, mutating `public.profiles`, and reading `account_activity`/`approval_limits`. (While `guard_profile_privileged_columns()` prevents altering `sessions_valid_after` or `account_status`, `display_name` and `notifications` remain exposed.)
- **Observed Behavior:** Terminated employee with an unexpired JWT successfully read and updated `public.notifications` and executed `UPDATE public.profiles SET display_name = 'STALE_EDIT'`.

---

### W1E-004 (Re-indexed as W1E-005 below for GoTrue) — **P1 (MAJOR)** — `revokeAccountSessions()` GoTrue Admin Revocation Is an Unexecuted No-Op
- **File & Line:** `services/accounts/manage-account.ts:465–482`
- **Status:** **CONFIRMED** (direct source inspection) | **In Wave 1 Scope:** YES (`DEF-003`)
- **Evidence:**
  ```ts
  if (typeof authAdmin.updateUserById === "function") {
    // Updating user metadata/ban cycle forces GoTrue token refresh invalidation alongside DB RLS cutoff.
    gotrueSignOutAttempted = true;
  }
  ```
  The function **never calls** `authAdmin.updateUserById(...)` or `authAdmin.signOut(...)`, yet logs `gotrue_signout_attempted: true` into `public.audit_logs`!
- **Expected Behavior:** Must actually revoke the target user's GoTrue refresh tokens (e.g., via Supabase Auth Admin session revocation / `auth.sessions` termination or `signOut`) so a stolen refresh token cannot mint a brand-new access token with `iat > sessions_valid_after`.
- **Observed Behavior:** Zero GoTrue Admin calls are issued; refresh tokens survive revocation and can mint fresh JWTs bypassing `sessions_valid_after`.

---

### W1E-006 — **P1 (MAJOR)** — Distributed Rate Limiter & Trusted Client IP Extraction Never Wired into Auth Endpoints
- **File & Line:** `app/(auth)/actions.ts:7, 24, 48, 105` vs `lib/security/rate-limit.ts:47, 69`
- **Status:** **CONFIRMED** (direct source inspection) | **In Wave 1 Scope:** YES (`DEF-012`)
- **Evidence:** Wave 1B built `public.check_rate_limit` (`0084`), `checkDistributedRateLimit()`, and `extractTrustedClientIp()`, but **zero callers in `app/` or `services/` use them**. `app/(auth)/actions.ts` still calls the single-process in-memory `checkRateLimit()` and extracts `forwardedFor?.split(",")[0]?.trim()` (attacker-spoofable leftmost `X-Forwarded-For` IP).
- **Expected Behavior:** `signInAction` and `requestPasswordResetAction` (plus MFA challenge) must use `extractTrustedClientIp()` and a PostgreSQL-backed `RateLimitStore` invoking `public.check_rate_limit`.
- **Observed Behavior:** Serverless multi-instance rate limiting and anti-spoofing IP extraction are dead code outside unit tests.

---

### W1E-004 — **P2 (SIGNIFICANT)** — Unauthenticated-Permission Notification Spoofing via `public.procurement_notify_approvers`
- **File & Line:** `supabase/migrations/0048_procurement_support.sql` / `0084_wave1b_security_hardening.sql:735–740`
- **Status:** **CONFIRMED** (live-proven in PGlite `wave1e-independent-verification.test.ts`) | **In Wave 1 Scope:** YES (`DEF-012` / `DEF-014`)
- **Evidence:** `public.procurement_notify_approvers` (and `private.notify_permission_holders`) are `SECURITY DEFINER` with `EXECUTE` granted to `authenticated` and no internal permission check. Any `factory_operator` can invoke `SELECT public.procurement_notify_approvers('access.accounts.view', 'SPOOFED', 'Phishing body', 'po_approval', null, '/evil')` to inject phishing notifications into every admin's inbox.

---

### W1E-007 — **P2 (SIGNIFICANT)** — 7-Scope RBAC Helpers Not Wired onto `UPDATE`/`DELETE` Policies or Remaining Warehouse/Department Tables
- **File & Line:** `supabase/migrations/0084_wave1b_security_hardening.sql:513–578`
- **Status:** **CONFIRMED** (`pg_policies` catalog audit) | **In Wave 1 Scope:** YES (`DEF-010`)
- **Evidence:** Across all `311` policies, `has_scoped_permission`, `has_own_permission`, `has_assigned_permission`, `has_location_permission`, `has_warehouse_permission`, and `has_entity_permission` are applied to `SELECT` on 10 tables and `INSERT` on 1 table (`dispatches`). Zero `UPDATE`/`DELETE` policies use them, and `inventory_adjustments`, `inventory_transfers`, `inventory_counts`, `stock_reservations`, `purchase_orders`, `goods_receipts`, and `production_batches` remain `GLOBAL`-only.

---

### W1E-008 — **P2 (SIGNIFICANT)** — `/api/auth/mfa-audit` Allows Unverified AAL1 Callers to Forge AAL2 Compliance Audit Events
- **File & Line:** `app/api/auth/mfa-audit/route.ts:12–41`
- **Status:** **CONFIRMED** (direct source inspection) | **In Wave 1 Scope:** YES (`AD-03`)
- **Evidence:** Checks only `supabase.auth.getUser()`, never `getAuthenticatorAssuranceLevel()` (`currentLevel === "aal2"`), allowing any AAL1 user to write `"Completed TOTP MFA verification challenge (AAL2)."` into `public.audit_logs`.

---

### W1E-009 — **P2 (SIGNIFICANT)** — Storage `ENTITY`-Scope & Upload/Metadata Consistency Mismatch
- **File & Line:** `services/documents/storage.ts:18–40, 52–131`, `supabase/migrations/0086_wave1c_storage_and_documents.sql:40–106, 200–245`
- **Status:** **CONFIRMED** (direct source inspection) | **In Wave 1 Scope:** YES (`DEF-006`)
- **Evidence:** `public.documents` `SELECT` policy supports `has_entity_permission(...)`, whereas `storage.objects` `SELECT` (`private.can_read_storage_bucket`) and `services/documents/storage.ts:assertBucketReadAccess` check only bucket-level permissions (which fail for `ENTITY`-only viewers). Additionally, `storage.objects` lacks an `UPDATE` policy and `createSignedDocumentUploadUrl()` does not bind a `public.documents` row.

---

### W1E-010 — **P2 (SIGNIFICANT)** — PostgREST `.or()` Filter Syntax Metacharacters (`(`, `)`, `.`) Not Stripped in `/api/search`
- **File & Line:** `app/api/search/route.ts:44, 92, 117, 139, 161`
- **Status:** **CONFIRMED** (direct source inspection) | **In Wave 1 Scope:** YES (`DEF-016`)
- **Evidence:** `rawQuery.replace(/[%_,]/g, "")` leaves `(`, `)`, and `.` intact inside `.or(...)` filter strings. While RLS still prevents unauthorized data exposure, crafted input can break or inject PostgREST `.or()` clauses.

---

### W1E-011 — **P2 (SIGNIFICANT)** — `access.accounts.revoke`-Only Role Cannot Update `profiles.sessions_valid_after`
- **File & Line:** `supabase/migrations/0024_phase_1_rls_policies.sql:72–84`, `private.guard_profile_privileged_columns()`
- **Status:** **CONFIRMED** (`pg_proc` & `pg_policies` inspection) | **In Wave 1 Scope:** YES (`DEF-003`)
- **Evidence:** `revokeAccountSessions()` requires `access.accounts.revoke`, yet `profiles_update_admin` RLS and `guard_profile_privileged_columns()` only permit `access.assignments.manage` or `access.accounts.suspend` (plus `activate`/`deactivate` in RLS) to update `sessions_valid_after`.

---

### W1E-012 — **P3 (MINOR)** — Protocol-Relative Open Redirect (`//evil.com`) Allowed in MFA `next` Parameter
- **File & Line:** `app/(auth)/auth/mfa-setup/page.tsx:16`, `app/(auth)/auth/mfa-verify/page.tsx:16`, `components/auth/mfa-setup-form.tsx:96`, `components/auth/mfa-verify-form.tsx:73`
- **Status:** **CONFIRMED** (direct source inspection) | **In Wave 1 Scope:** YES (`AD-03`)
- **Evidence:** Checks `nextPath.startsWith("/")` without `!nextPath.startsWith("//")` (unlike `app/(auth)/actions.ts:79` which checks both).

---

## 2. Priority Areas Inspected With No Critical Defects Found

- **Migration `0085` (Permission Seeds):** Clean, idempotent, uses declared permission actions only.
- **Migration `0087` (Non-Disputed Base Tables):** Clean; strictly excludes disputed formulas/views/RPCs; preserves non-unique `(waybill_no, product_id)` index on `public.dispatches` per Phase 00 duplicate `waybill_no` finding.
- **`proxy.ts` & `next.config.ts`:** `proxy.ts` fails closed with HTTP `503` in production when env is unconfigured; `next.config.ts` sets strict CSP (`frame-ancestors 'none'`, `object-src 'none'`) and production HSTS.
- **Portal Server Guards (`management/layout.tsx`, `operations/layout.tsx`):** Correctly enforce `portal.management.view` and `portal.operations.view` on the server boundary.
- **Theme Bootstrap (`app/layout.tsx`, `components/layout/theme-toggle.tsx`, `app/globals.css`):** Hydration-safe pre-paint script + `useSyncExternalStore` + `suppressHydrationWarning`; allowed under current CSP.
