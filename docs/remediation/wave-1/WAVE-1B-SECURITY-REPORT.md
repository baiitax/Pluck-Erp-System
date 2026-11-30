# Wave 1B — Security, Auth, Authorization & RLS Hardening Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Branch:** `remediation/wave-1` (local only — uncommitted, unpushed)  
**Base Commit:** `68302a64725b464b8ecd93f40f6e6ff6fc073ed1`  
**Workstream Gate:** **`WAVE_1B_LOCAL_CODE_AND_DB = PASS` | `LIVE_GOTRUE_E2E = BLOCKED (LOCAL_DOCKER_UNAVAILABLE)`**

---

## 1. Executive Summary

Wave 1B implemented and locally verified all code, SQL migration, RLS policy, permission-scope, MFA, security header, rate-limiter, and service-guard controls for `DEF-003`, `DEF-004`, `DEF-010`, `AD-03`, `DEF-011`, `DEF-012`, and `DEF-018`.

**Critical Environment Honesty Disclosure (Section 2.2 / 6.7):**  
`docker`, `supabase` CLI, `psql`, and system `chromium` are **not installed** in this sandbox. Therefore:
- All **PostgreSQL schema, RLS, JWT claim, termination cascade, 7-scope RBAC, rate-limit RPC, and 136 `SECURITY DEFINER` privilege invariants** were executed and verified in **real PostgreSQL via PGlite** (`8` suites / `161/161` PASS).
- All **TypeScript/Next.js application guards, JWT parsing, MFA routes, CSP/HSTS headers, proxy fail-closed logic, and 6 read-service permission guards** were executed and verified via `tsc --noEmit`, `eslint`, `vitest` (`14` suites / `193/193` PASS), and `next build` (PASS).
- Tests requiring a **live Supabase GoTrue HTTP Auth server** (real TOTP QR enrollment against GoTrue, live `admin.auth.admin` refresh-token invalidation, and headless browser E2E login/MFA flow) are explicitly recorded as **`BLOCKED (LOCAL_DOCKER_UNAVAILABLE)`** and are **NOT** claimed as proven by PGlite or unit tests.

---

## 2. Implemented Controls & File Evidence

| Defect / Decision | Remediation Implemented | Exact Files Changed / Added | Local Verification Status | Live GoTrue Status |
|---|---|---|---|---|
| **DEF-003** (Session revocation bypass via `lastSignInAt` & missing DB check) | 1) Added `private.jwt_issued_at()` in `0084` checking `(auth.jwt() ->> 'iat')` fail-closed against `profiles.sessions_valid_after` inside `private.current_profile_id()` (backing all 314+ RLS policies).<br>2) Created `lib/auth/jwt.ts` (`parseJwtClaims`, `isSessionTokenRevoked`).<br>3) Replaced `lastSignInAt` comparison in `services/auth/resolve-principal.ts` with per-token JWT `iat` comparison.<br>4) Hardened `revokeAccountSessions()` in `services/accounts/manage-account.ts` with `+1s` clock-skew cutoff and GoTrue admin revocation hook. | `supabase/migrations/0084_wave1b_security_hardening.sql`<br>`lib/auth/jwt.ts`<br>`services/auth/resolve-principal.ts`<br>`services/accounts/manage-account.ts` | **PASS** (PGlite proves stale Session 1 JWT denied even after newer `last_login_at`, missing `iat` denied, fresh Session 2 JWT allowed) | **BLOCKED** (`LOCAL_DOCKER_UNAVAILABLE` — GoTrue refresh-token revocation requires live GoTrue) |
| **DEF-004** (Terminated employee DB RLS access & cascade) | 1) Added `employees.employment_status not in ('terminated','suspended','resigned','retired')` directly inside `private.current_profile_id()` (enforced on every RLS table).<br>2) Added `employees_cascade_termination` trigger (`private.cascade_employee_termination()`) that respects `0017` lifecycle transitions, deactivates linked `profiles` & `user_roles`, stamps `sessions_valid_after`, preserves historical rows/FKs, and writes immutable `audit_logs` (`employee.access_revoked`). | `supabase/migrations/0084_wave1b_security_hardening.sql`<br>`services/auth/resolve-principal.ts` | **PASS** (PGlite proves immediate deactivation, role revocation, audit row, historical row retention, and 0-row RLS isolation) | N/A (enforced in PostgreSQL + app) |
| **DEF-010** (5 of 7 RBAC scopes unimplemented in RLS) | 1) Created `public.user_scope_assignments` (RLS enabled) for `LOCATION`, `WAREHOUSE`, and `ENTITY` grants.<br>2) Implemented `SECURITY DEFINER` (`search_path = public, pg_temp`) helpers for all 7 verified scopes: `GLOBAL`, `DEPARTMENT`, `OWN_RECORDS`, `ASSIGNED_RECORDS` (including active approved delegations), `LOCATION`, `WAREHOUSE` (including parent `LOCATION` inheritance), and `ENTITY`.<br>3) Upgraded RLS policies on `employees`, `sites`, `warehouses`, `inventory_lots`, `inventory_movements`, `purchase_requisitions`, `quality_inspections`, and `quality_ncrs`. | `supabase/migrations/0084_wave1b_security_hardening.sql`<br>`tests/database/wave1b-security.test.ts` | **PASS** (All 7 scopes verified with positive + negative cross-boundary queries in PGlite) | N/A |
| **AD-03** (Mandatory MFA for 6 privileged roles) | 1) Added `public.roles.requires_mfa` (`boolean NOT NULL DEFAULT false`) and set `true` on **exact 6 approved roles**: `super_administrator`, `system_administrator`, `managing_director`, `general_manager`, `finance_manager`, `treasury_officer`.<br>2) Extended `private.protect_system_role()` trigger to block disabling `requires_mfa` on those 6 roles (`42501`).<br>3) Enforced `aal = 'aal2'` inside `private.current_profile_id()` (DB RLS) AND `resolveCurrentPrincipal()` / `requireActiveProfile()` (app).<br>4) Built `/auth/mfa-setup`, `/auth/mfa-verify`, `/api/auth/mfa-audit`, dashboard layout redirects, and non-self audited `resetUserMfaFactors()` recovery service. | `supabase/migrations/0084_wave1b_security_hardening.sql`<br>`lib/permissions/definitions.ts`<br>`types/database.types.ts`<br>`types/auth.types.ts`<br>`services/auth/resolve-principal.ts`<br>`services/authorization/require-permission.ts`<br>`services/accounts/manage-account.ts`<br>`app/(dashboard)/layout.tsx`<br>`app/(auth)/auth/mfa-setup/page.tsx`<br>`app/(auth)/auth/mfa-verify/page.tsx`<br>`components/auth/mfa-setup-form.tsx`<br>`components/auth/mfa-verify-form.tsx`<br>`app/api/auth/mfa-audit/route.ts` | **PASS** (PGlite proves AAL1 denied / AAL2 allowed for privileged roles, AAL1 allowed for operational roles, `requires_mfa` tamper blocked; Next.js routes compile cleanly) | **BLOCKED** (`LOCAL_DOCKER_UNAVAILABLE` — live GoTrue TOTP enrollment/challenge requires local Supabase Auth) |
| **DEF-011** (Missing CSP/HSTS & fail-open proxy) | 1) Added strict `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `default-src 'self'`) and production `Strict-Transport-Security` in `next.config.ts`.<br>2) Hardened `proxy.ts` to fail closed with HTTP `503` in production if Supabase environment variables are missing. | `next.config.ts`<br>`proxy.ts` | **PASS** (Verified in `wave1b-security-services.test.ts` + `next build`) | N/A |
| **DEF-012** (In-memory rate limiter + 136 `SECURITY DEFINER` audit) | 1) Created `public.rate_limit_buckets` (RLS enabled, default-deny) + `public.check_rate_limit()` RPC (`service_role` only).<br>2) Upgraded `lib/security/rate-limit.ts` with `checkDistributedRateLimit()` store abstraction + `extractTrustedClientIp()` anti-spoofing.<br>3) Audited all **136** `SECURITY DEFINER` functions in `public` & `private`: `0` missing `search_path`; discovered and remediated **86** functions that previously inherited default PostgreSQL `PUBLIC`/`anon` EXECUTE privileges (now **0** `PUBLIC`, **0** `anon`). | `supabase/migrations/0084_wave1b_security_hardening.sql`<br>`lib/security/rate-limit.ts`<br>`tests/database/wave1b-security.test.ts` | **PASS** (PGlite proves atomic DB rate-limit, blocks direct `authenticated` access, confirms 136/136 `SECURITY DEFINER` clean) | N/A |
| **DEF-018** (6 unguarded Phase 0/1 read services) | Added explicit `await requirePermission(...)` before database access on all 20 exported read functions across all 6 services (`get-departments`, `get-employees`, `get-users`, `get-roles`, `get-permissions`, `get-audit-events`). | `services/departments/get-departments.ts`<br>`services/employees/get-employees.ts`<br>`services/users/get-users.ts`<br>`services/roles/get-roles.ts`<br>`services/permissions/get-permissions.ts`<br>`services/audit/get-audit-events.ts` | **PASS** (Verified by `wave1b-security-services.test.ts` + `tsc`) | N/A |

---

## 3. Verification Matrix Summary

| Command | Result | Details |
|---|---|---|
| `npm run typecheck` | **PASS** | `0` errors |
| `npm run lint` | **PASS** | `0` errors (`1` pre-existing `data-table.tsx:47` warning targeted in Wave 1D) |
| `npm run test:unit` | **PASS** | `14` files, `193/193` tests (`+14` new Wave 1B security unit tests) |
| `npm run test:database` | **PASS** | `8` files, `161/161` tests (`+10` new Wave 1B PGlite security/RLS/MFA/7-scope/audit tests) |
| `npm run build` | **PASS** | All routes compiled cleanly, including `/auth/mfa-setup`, `/auth/mfa-verify`, `/api/auth/mfa-audit` |
| Live GoTrue TOTP / Browser E2E | **BLOCKED** | `LOCAL_DOCKER_UNAVAILABLE` (requires `docker` + `supabase start` + browser runtime) |

---

## 4. Remaining External Prerequisite

- **`Q-01` (Owner Action Only):** Repository privatization and credential rotation remain `OWNER_ACTION_PENDING` and were not touched.
- **Staging / Local Docker Gate:** Before production deployment (outside Wave 1 local scope), execute live GoTrue TOTP enrollment, AAL2 challenge, and `admin.auth.admin` refresh-token revocation against a Dockerized local Supabase or staging project.
