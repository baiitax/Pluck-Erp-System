# Wave 1F — Independent Post-Remediation Security Review

**Date:** 2026-11-29 (Africa/Lagos)  
**Reviewer Posture:** Adversarial catalog & source inspection post-`0088_wave1f_security_remediation.sql`

---

## 1. Live PostgreSQL 17 Catalog Verification (`0001`–`0088`)

| Catalog Invariant | Pre-Wave 1F (Wave 1E) | Post-Wave 1F (`0088`) | Verdict |
|---|---|---|---|
| Total migrations applied cleanly from empty DB | `87` (`0001`–`0087`) | **`88` (`0001`–`0088`)** | **PASS** |
| `public` tables with `relrowsecurity = false` | `0` | **`0`** | **PASS** |
| Total `SECURITY DEFINER` functions (`public` + `private`) | `138` | **`141`** (`+is_active_pre_mfa_session`, `+revoke_auth_sessions_for_user`, `+admin_revoke_user_sessions`) | **PASS** |
| `SECURITY DEFINER` missing explicit `search_path` | `0` | **`0`** | **PASS** |
| `SECURITY DEFINER` with `PUBLIC` or `anon` EXECUTE | `0` | **`0`** | **PASS** |
| `private.seed_role_permissions` callable by `authenticated` | **YES (P0)** | **NO (`false`)** | **PASS** |
| `private.notify_permission_holders` callable by `authenticated` | **YES (P2)** | **NO (`false`)** | **PASS** |
| `private.recalculate_production_batch_totals` callable by `authenticated` | **YES (P3)** | **NO (`false`)** | **PASS** |
| `public.admin_revoke_user_sessions` callable by `authenticated`/`anon` | N/A | **NO (`service_role` ONLY)** | **PASS** |
| Total `public` RLS policies | `311` | **`312`** | **PASS** |
| Raw `auth.uid()` policies missing active-session/permission guard | **5+ policies (P1)** | **`0` (`[]`)** | **PASS** |
| 7-Scope RBAC write policies (`INSERT`/`UPDATE`) | `1` (`dispatches_insert`) | **`24` scoped write policies** across `inventory_lots`, `inventory_movements`, `inventory_transfers`, `production_batches`, `goods_receipts`, `purchase_orders`, `purchase_requisitions`, `quality_inspections`, `quality_ncrs`, `dispatches`, `export_shipments` | **PASS** |

---

## 2. Targeted Security Review of Wave 1F Fixes

1. **AAL1 Pre-MFA Scope Minimization (`W1E-002`):** `private.is_active_pre_mfa_session()` enforces **all** session invariants (`is_active`, `account_status = 'active'`, `jwt_issued_at() >= sessions_valid_after`, active `employees.employment_status`) and is used **exclusively** on `user_roles_select` (own rows) and `roles_select` (only roles actively assigned to `auth.uid()`). Operational tables (`departments`, `employees`, `bank_accounts`, `inventory_*`, `procurement_*`, `quality_*`, `documents`, `notifications`) still strictly enforce `private.is_active_principal()` (`AAL2` required for the 6 `AD-03` roles). **Zero AAL1 privilege bleed confirmed.**
2. **Real GoTrue Session Revocation (`W1E-005`):** `revokeAccountSessions()` invokes `admin.rpc("admin_revoke_user_sessions", { p_user_id })` (deleting `auth.refresh_tokens` and `auth.sessions`), with a real `updateUserById({ ban_duration: "1s" }) -> updateUserById({ ban_duration: "none" })` fallback if the RPC is unavailable, and logs honest `gotrue_refresh_tokens_revoked`, `revocation_method`, and `revocation_error`. **No silent no-op remains.**
3. **Distributed Rate Limiter & Anti-Spoofing IP (`W1E-006`):** `app/(auth)/actions.ts` now extracts client IP via `extractTrustedClientIp(headerStore)` (preferring `x-vercel-forwarded-for`, `cf-connecting-ip`, `x-real-ip`, or rightmost `x-forwarded-for`) and routes both `signInAction` and `requestPasswordResetAction` through `checkDistributedRateLimit()` backed by PostgreSQL `public.check_rate_limit`.
4. **No New P0/P1 Defects or Disputed Business Rules Introduced:** Verified zero financial formulas, zero inventory valuation/ATP/COGS logic, zero edits to `0001`–`0087`, and zero changes to `Q-01`–`Q-15`, `AD-02`, `AD-04`, or `DISC-01`–`DISC-10`.
