# Wave 1G — Track A: PostgreSQL Migration & Security Acceptance Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Real PostgreSQL Server Execution Status:** **`BLOCKED BY INFRASTRUCTURE`** (`postgres` / `initdb` / `psql` / `docker` absent; global installation prohibited without authorization)  
**Embedded PGlite Supporting Evidence Status:** **`EXECUTED AND PASSED`** (`12` suites, `190/190` tests passed; includes new verification-only `tests/database/wave1g-independent-acceptance.test.ts` `6/6`)

> **Honesty Notice (Section 5):** Per Wave 1G rules, PGlite results below are **supporting evidence only** and do **not** replace real PostgreSQL server verification. Full Track A acceptance remains incomplete until migrations `0001`–`0088` and the test suite run against a disposable local PostgreSQL 17 instance.

---

## 1. Sub-Track Verification Matrix

| Area | Real PostgreSQL Status | PGlite Supporting Evidence | Independent Finding / Notes |
|---|---|---|---|
| **A1 — Fresh Migration Execution (`0001`–`0088`)** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** | Exactly `88` monotonically numbered migrations (`0001`..`0088`), `0` gaps/duplicates, `0` public tables with `relrowsecurity = false`, `0` `SECURITY DEFINER` with `PUBLIC`/`anon` `EXECUTE`, `0` missing `search_path`. |
| **A2 — `SECURITY DEFINER` Privilege Testing** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** (for Wave 1E targets) / **NEW P2 FINDINGS** | Direct invocation of `private.seed_role_permissions`, `private.notify_permission_holders`, `private.recalculate_production_batch_totals`, and `public.admin_revoke_user_sessions` rejected with `permission denied` for `anon`, `factory_operator`, AND AAL2 `super_administrator`; `service_role` succeeded on `admin_revoke_user_sessions`. **However**, adversarial audit of all `68` `authenticated`-callable `SECURITY DEFINER` functions uncovered **`W1G-001` (P2)** (`public.inventory_consume_goods_receipt` / `inventory_consume_pending_receipts` lack caller permission/active-principal guards) and **`W1G-003` (P2)** (numbering helpers callable by deactivated users; `user_requires_mfa(uuid)` allows cross-user boolean enumeration). |
| **A3 — MFA & Session Boundary Tests** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** | Verified **all 6** `AD-03` roles (`super_administrator`, `system_administrator`, `managing_director`, `general_manager`, `finance_manager`, `treasury_officer`) have `requires_mfa = true`, block `public.departments` at `aal1`, return ONLY own role row at `aal1`, pass `is_active_principal()` at `aal2`. Exact `+1s` boundary proved: `iat = cutoff - 1s` → DENIED, `iat = cutoff` → ALLOWED, `iat = cutoff + 1s` → ALLOWED, missing/non-numeric `iat` → DENIED. |
| **A4 — Termination & Account Lifecycle** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** (with **`W1G-002`** residual noted) | Terminated employee holding pre-termination JWT got `0` rows on `user_roles`, `notifications`, `account_activity`, `approval_limits`, `employees`, `documents`, and `0` rows updated on `profiles`. Historical employee, profile, role, and `audit_logs` records remained intact; rollback atomicity verified (`wave1e-independent-verification.test.ts` A3). **Residual (`W1G-002`, P2):** `public.profiles.profiles_select` (`0024:56–63`) still includes raw `id = auth.uid()`, so terminated/revoked JWTs can still `SELECT` their own profile row (contradicting Wave 1F's claim of `0` raw `auth.uid()` policies). |
| **A5 — Seven-Scope RBAC (`GLOBAL`..`ENTITY`)** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** | Independently tested `LOCATION` (`sites` + inherited `warehouses` + revocation via `is_active = false`), `WAREHOUSE` (read + write + cross-warehouse denial), `ENTITY` (`export_shipments` read + update + cross-entity denial + `documents` parity), `DEPARTMENT` (`employees` cross-department denial), `OWN_RECORDS`, `ASSIGNED_RECORDS`, and `GLOBAL`. |
| **A6 — Authentication Rate Limiting** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** (DB + Unit) | `public.check_rate_limit` denied for `authenticated`/`anon`, atomic for `service_role` (`2` allowed, `3rd` blocked with `retry_after_seconds > 0`). Unit tests proved `extractTrustedClientIp` resists spoofed leftmost `X-Forwarded-For` and `checkDistributedRateLimit` shares counters across instances. Live multi-instance PostgreSQL concurrency pending real PG. |
| **A7 — Procurement Notification RPC** | `BLOCKED BY INFRASTRUCTURE` | **EXECUTED AND PASSED** | `public.procurement_notify_approvers` denied for `anon`, `factory_operator`, and cross-module `access.*` targets (`42501`); allowed for active `procurement_officer` targeting `procurement.*`. |
| **A8 — Search & Redirect Security** | `N/A` (app layer; unit executed) | **EXECUTED AND PASSED** (with **`W1G-004`** P3 noted) | Search sanitizer strips `[%_,().*\\"'\r\n\t\0]` across unicode, 500-char, empty, and PostgREST injection payloads. Redirect sanitizer blocks `//evil.com`, `///evil.com`, `https://evil.com`, `javascript:alert(1)`, `/\evil.com`, CRLF. **Minor gaps (`W1G-004`, P3):** `app/auth/callback/route.ts:13` does not call `sanitizeInternalRedirectPath()`, and `lib/auth/redirect.ts` does not reject encoded `/%2f/evil.com` or `/%5c/evil.com`. |

---

## 2. Live PGlite Catalog Snapshot (`0001`–`0088`)

- **Migrations Applied:** `88` (`0001_create_departments.sql` → `0088_wave1f_security_remediation.sql`)
- **`public` Tables Without RLS:** `0` (`[]`)
- **`SECURITY DEFINER` Functions Missing `search_path`:** `0` (`[]`)
- **`SECURITY DEFINER` Callable by `PUBLIC` or `anon`:** `0` (`[]`)
- **`SECURITY DEFINER` Callable by `authenticated`:** `68` (audited individually; see `06-INDEPENDENT-SECURITY-REVIEW.md`)
- **Policies Referencing `auth.uid()` (`public`/`storage`):** `17` (`16` guarded by `is_active_principal()`, `is_active_pre_mfa_session()`, `has_permission()`, or `can_write_storage_bucket()`; `1` unguarded self-`SELECT` disjunct on `public.profiles.profiles_select` — logged as `W1G-002`).

---

## 3. Reproducible Real-PostgreSQL Execution Command (For Docker Workstation)

```bash
cd /home/user/pluck-agro-erp
supabase start && supabase db reset
# Verify all 88 migrations applied cleanly to real PostgreSQL 17 on 127.0.0.1:54322
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -c "select count(*) from supabase_migrations.schema_migrations;"
```
