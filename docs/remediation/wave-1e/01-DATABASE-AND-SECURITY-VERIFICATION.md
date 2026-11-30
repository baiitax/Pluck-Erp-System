# Wave 1E — Track A: Database & Security Verification Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Database Engine Used:** Disposable fresh in-memory PostgreSQL 17 (`@electric-sql/pglite`, 100% local)  
**Track A Verdict:** **`FAIL — NOT ACCEPTED — REMEDIATION REQUIRED`**

---

## 1. Fresh Migration Sequence Integrity (`0001`–`0087`)

| Check | Status | Evidence |
|---|---|---|
| Empty DB → apply all migrations sequentially | **PASS** | All **87** migrations (`0001_create_departments.sql` → `0087_wave1c_non_disputed_foundations.sql`) applied cleanly in order with 0 errors, 0 skipped files, 0 duplicate objects. |
| RLS enabled on every `public` table | **PASS** | `pg_class` audit confirmed **0** tables in `public` with `relrowsecurity = false`. |
| Total `public` RLS policies active | **INFO** | **311** active RLS policies in `pg_policies`. |
| Exact 6 approved privileged MFA roles (`AD-03`) | **PASS** | `finance_manager`, `general_manager`, `managing_director`, `super_administrator`, `system_administrator`, `treasury_officer`; `protect_system_role()` blocks setting `requires_mfa = false`. |

---

## 2. Session Invalidation Verification (`DEF-003`)

| Test Case | Engine | Status | Notes |
|---|---|---|---|
| Valid token issued after `sessions_valid_after` | PGlite | **PASS** | `public.is_active_principal() = true` |
| Pre-cutoff token (`iat = cutoff - 1s`) | PGlite | **PASS** | Rejected (`false`) even when `last_login_at > cutoff` (proves non-resurrection) |
| Exact boundary (`iat == cutoff`) | PGlite | **PASS** | Accepted (`>=` boundary works as designed) |
| Missing `iat` claim | PGlite | **PASS** | Fails closed (`false`) |
| Account deactivation (`account_status = 'deactivated'`) | PGlite | **PASS** | Rejected immediately even with fresh `iat` |
| Terminated employee (`employment_status = 'terminated'`) | PGlite | **PASS** | `private.current_profile_id()` returns `null` |
| Self-unrevocation attempt (`UPDATE profiles SET sessions_valid_after = epoch`) | PGlite | **PASS (for column)** | `private.guard_profile_privileged_columns()` preserves `sessions_valid_after` |
| **Revoked/terminated user updating `profiles.display_name` or reading/updating `notifications`** | PGlite | **FAIL (`W1E-003` — P1)** | `profiles_update_self`, `notifications_select`, and `notifications_update` check ONLY `auth.uid()` without `private.is_active_principal()`! |
| **Live GoTrue refresh-token revocation & expired JWT rejection** | GoTrue | **BLOCKED (Track B) + FAIL by code review (`W1E-005` — P1)** | `manage-account.ts:465-482` never actually calls GoTrue Admin sign-out/updateUser! |

---

## 3. Employee Termination Verification (`DEF-004`)

| Test Case | Status | Evidence |
|---|---|---|
| Active employee → terminated cascade | **PASS** | Trigger `employees_cascade_termination` sets `profiles.account_status = 'deactivated'`, `is_active = false`, deactivates all `user_roles`, advances `sessions_valid_after` by `+1s`, preserves `employees` row. |
| Transaction rollback atomicity | **PASS** | Verified `BEGIN; UPDATE employees SET employment_status='terminated'; ROLLBACK;` cleanly restores `employees`, `profiles`, and `user_roles` with zero inconsistent state. |
| Audit log creation & immutability | **PASS** | `employee.access_revoked` created; `UPDATE` and `DELETE` on `public.audit_logs` rejected by append-only trigger. |
| **Post-termination RLS leak on raw `auth.uid()` policies** | **FAIL (`W1E-003` — P1)** | Terminated employee with unexpired JWT can still `SELECT`/`UPDATE` `public.notifications`, `UPDATE` `public.profiles.display_name`, and `SELECT` `public.account_activity`, `public.approval_limits`, `public.user_roles`, and `public.profiles`. |
| Unresolved lifecycle ambiguity (non-employee/service accounts) | **INFO** | Profiles with `employee_id IS NULL` are intentionally allowed by `0084:128` (`p.employee_id is null or ...`) and have no employee termination cascade; lifecycle governance for service/contractor accounts remains unformalized. |

---

## 4. Seven RBAC Scopes Verification (`DEF-010`)

### 4.1 Scope Helper Functional & Policy Wiring Matrix

| Protected Resource | Wired Scope Helper(s) | Operations Wired | Operations NOT Scope-Wired (`GLOBAL` only) | Test Status |
|---|---|---|---|---|
| `public.employees` | `has_scoped_permission` (`DEPARTMENT`), `has_own_permission` (`OWN_RECORDS`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PASS** (SELECT isolation verified) |
| `public.sites` | `has_location_permission` (`LOCATION`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PASS** (SELECT verified) |
| `public.warehouses` | `has_warehouse_permission` (`WAREHOUSE`), `has_location_permission` (`LOCATION`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PASS** (SELECT verified) |
| `public.inventory_lots` | `has_warehouse_permission` (`WAREHOUSE`/`LOCATION`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PARTIAL (`W1E-007` — P2)** |
| `public.inventory_movements` | `has_warehouse_permission` (`WAREHOUSE`/`LOCATION`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PARTIAL (`W1E-007` — P2)** |
| `public.purchase_requisitions` | `has_scoped_permission` (`DEPARTMENT`), `has_own_permission` (`OWN_RECORDS`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PARTIAL (`W1E-007` — P2)** |
| `public.quality_inspections` | `has_assigned_permission` (`ASSIGNED_RECORDS`), `has_own_permission` (`OWN_RECORDS`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PARTIAL (`W1E-007` — P2)** |
| `public.quality_ncrs` | `has_assigned_permission` (`ASSIGNED_RECORDS`), `has_own_permission` (`OWN_RECORDS`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PARTIAL (`W1E-007` — P2)** |
| `public.tickets` | `has_scoped_permission`, `has_own_permission`, `has_assigned_permission` | `SELECT` | `UPDATE` (uses `tickets.ticket.manage` or self-open) | **PASS** |
| `public.dispatches` | `has_warehouse_permission` (`WAREHOUSE`/`LOCATION`) | `SELECT`, `INSERT` | `UPDATE` | **PASS** (SELECT, authorized INSERT, cross-WH denial, missing-scope denial, invalid FK denial verified in `A4`) |
| `public.export_shipments` | `has_entity_permission` (`ENTITY`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PASS** (SELECT verified) |
| `public.documents` | `has_entity_permission` (`ENTITY`) | `SELECT` | `INSERT`, `UPDATE`, `DELETE` | **PASS** (SELECT verified; see `W1E-009` on Storage download) |

**Scope Finding (`W1E-007` — P2):** While all 7 helper functions work accurately on `SELECT` (and `dispatches` `INSERT`), **zero `UPDATE` or `DELETE` policies** across the 311 database policies use the new scope helpers, and other warehouse/department tables (`inventory_adjustments`, `inventory_transfers`, `inventory_counts`, `stock_reservations`, `purchase_orders`, `goods_receipts`, `production_batches`) remain `GLOBAL`-only.

---

## 5. Independent 138-Function `SECURITY DEFINER` Audit (CRITICAL P0 DEFECT FOUND)

Direct `pg_proc` catalog audit across `0001`–`0087` found **138** `SECURITY DEFINER` functions (Wave 1B counted 136 before `0086` added `can_read_storage_bucket` and `can_write_storage_bucket`):

| Metric | Count | Status |
|---|---|---|
| Total `SECURITY DEFINER` functions (`public` + `private`) | **138** | Verified |
| Missing explicit `search_path` (`proconfig`) | **0** | **PASS** |
| Granted `EXECUTE` to `PUBLIC` | **0** | **PASS** (revocation verified) |
| Granted `EXECUTE` to `anon` | **0** | **PASS** (revocation verified) |
| Granted `EXECUTE` to `service_role` | **138** | Verified |
| Granted `EXECUTE` to `authenticated` | **70** (`30` `public.*` + `40` `private.*`) | **FAIL — P0 DEFECT (`W1E-001`)** |

### Confirmed P0 Privilege Escalation (`W1E-001`)
- **`0084_wave1b_security_hardening.sql:735–740`** loops over EVERY non-trigger `SECURITY DEFINER` function in `private` and executes `GRANT EXECUTE ... TO authenticated` (excluding only 3 functions).
- Because `authenticated` holds `USAGE` on schema `private` (`has_schema_privilege('authenticated', 'private', 'USAGE') = true`), **`authenticated` was explicitly granted `EXECUTE` on `private.seed_role_permissions(text, text[])`**, a `SECURITY DEFINER` migration seeding helper with **NO internal authorization check**!
- **Live PGlite Proof (`tests/database/wave1e-independent-verification.test.ts` → `W1E-001` FAILED):** A `factory_operator` executed `SELECT private.seed_role_permissions('factory_operator', array['access.roles.assign']::text[])` with **zero error** and immediately gained `private.has_permission('access.roles.assign') = true` (full privilege escalation to arbitrary permissions).
- **Additional Over-Permissive `SECURITY DEFINER` RPCs (`W1E-004` — P2):**
  - `public.procurement_notify_approvers(...)` and `private.notify_permission_holders(...)` have no internal permission guard and allow any `authenticated` user (`factory_operator`) to inject arbitrary spoofed notifications into administrator inboxes (live-proven in `W1E-004`).
  - `public.next_employee_number()` and `public.next_master_reference()` allow any `authenticated` user to advance sequences without holding create permissions (`INFO`/`P3`).
  - `private.recalculate_production_batch_totals(uuid)` is callable directly by `authenticated` without internal permission check (`P3`).

---

## 6. Track A Acceptance Verdict

**`FAIL — NOT ACCEPTED — REMEDIATION REQUIRED`** due to empirically proven `W1E-001` (P0), `W1E-002` (P1 — `roles_select` blocks AAL1 MFA resolution), `W1E-003` (P1 — raw `auth.uid()` RLS leak for terminated/revoked users), and `W1E-004` (P2).
