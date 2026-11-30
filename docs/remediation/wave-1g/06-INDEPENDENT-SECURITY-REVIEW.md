# Wave 1G — Final Independent Security Review

**Date:** 2026-11-29 (Africa/Lagos)  
**Methodology:** Independent line-by-line inspection of migrations `0084`–`0088`, auth/portal/storage/search/rate-limit source files, and live PGlite catalog/invocation probing across all `68` `authenticated`-callable `SECURITY DEFINER` functions and all `17` `auth.uid()` RLS policies.  
**Policy:** Verification-only — **zero application or migration files modified**.

---

## 1. Independent Re-Verification of Wave 1E Defects (`W1E-001`–`W1E-013`)

| Prior ID | Severity | Wave 1F Claim | Independent Wave 1G Verdict | Basis / Caveat |
|---|---|---|---|---|
| **W1E-001** | **P0** | CLOSED | **VERIFIED REMEDIATED (PGlite)** | `seed_role_permissions`, `notify_permission_holders`, `recalculate_production_batch_totals` all throw `permission denied` for `anon`, `factory_operator`, and AAL2 `super_administrator`. Real PostgreSQL execution still pending. |
| **W1E-002** | **P1** | CLOSED LOCALLY | **VERIFIED IN CODE/PGlite; RUNTIME `BLOCKED`** | All 6 `AD-03` roles read ONLY own role row at `aal1` and `0` rows from `departments`; `signInAction` redirects to `/auth/mfa-setup` or `/auth/mfa-verify` without `signOut()`. Live GoTrue TOTP E2E remains unexecuted (`BLOCKED`). |
| **W1E-003** | **P1** | CLOSED | **VERIFIED FOR 5 REPORTED POLICIES; RESIDUAL `W1G-002` FOUND** | `notifications_*`, `profiles_update_self`, `account_activity_select`, `approval_limits_select`, and `user_roles_select` all block terminated/revoked JWTs. **However**, Wave 1F's claim of "`0` raw `auth.uid()` policies" missed `public.profiles.profiles_select` (`0024:56–63`, see `W1G-002`). |
| **W1E-005** | **P1** | CLOSED LOCALLY | **VERIFIED IN CODE/PGlite; RUNTIME `BLOCKED`** | `public.admin_revoke_user_sessions` is `service_role`-only and deletes `auth.refresh_tokens` + `auth.sessions`; `manage-account.ts` calls it with `ban_duration` fallback and logs truthful telemetry. Live GoTrue refresh-token rejection remains unexecuted (`BLOCKED`). |
| **W1E-006** | **P1** | CLOSED | **VERIFIED IN CODE/UNIT/PGlite; LIVE MULTI-INSTANCE `BLOCKED`** | `app/(auth)/actions.ts` wired to `extractTrustedClientIp()` and `checkDistributedRateLimit(..., { store: createPostgresRateLimitStore() })`; `public.check_rate_limit` is `service_role`-only and atomic. |
| **W1E-004** | **P2** | CLOSED | **VERIFIED REMEDIATED (PGlite)** | `procurement_notify_approvers` blocks `anon`, `factory_operator`, and non-`procurement.*` targets (`42501`). |
| **W1E-007** | **P2** | CLOSED | **VERIFIED REMEDIATED (PGlite)** | `LOCATION`, `WAREHOUSE`, `ENTITY`, `DEPARTMENT`, `OWN_RECORDS`, `ASSIGNED_RECORDS`, and `GLOBAL` verified on reads and writes including revocation. |
| **W1E-008** | **P2** | CLOSED | **VERIFIED IN CODE/UNIT; RUNTIME `BLOCKED`** | `/api/auth/mfa-audit` checks `getAuthenticatorAssuranceLevel()` `currentLevel === "aal2"` and returns `403` otherwise. |
| **W1E-009** | **P2** | CLOSED LOCALLY | **VERIFIED IN CODE/PGlite; RUNTIME `BLOCKED` + `W1G-006`** | `ENTITY`-scoped Storage read parity & `wave1c_storage_update` verified; minor DB-layer `staff-records` prefix gap logged as `W1G-006` (P3). |
| **W1E-010** | **P2** | CLOSED | **VERIFIED IN CODE/UNIT** | `lib/validation/search.ts` strips `[%_,().*\\"'\r\n\t\0]`; verified across fuzzing suite. |
| **W1E-011** | **P2** | CLOSED | **VERIFIED REMEDIATED (PGlite)** | `access.accounts.revoke` updates `sessions_valid_after` while `account_status`/`is_active`/`employee_id` remain guarded. |
| **W1E-012** | **P3** | CLOSED | **VERIFIED FOR MFA FILES; RESIDUAL `W1G-004` FOUND** | MFA pages/forms & `actions.ts` use `sanitizeInternalRedirectPath()`; `app/auth/callback/route.ts:13` was missed (`W1G-004`). |
| **W1E-013** | **INFO** | CLOSED | **VERIFIED** | Addendum present in `/home/user/docs/remediation/wave-1/WAVE-1-CHANGE-INVENTORY.md`. |

---

## 2. New Independent Findings Discovered in Wave 1G (`W1G-001`–`W1G-007`)

> **Severity Assessment:** Zero new P0 or P1 findings were discovered. All 7 findings below are **P2 (Significant)** or **P3 (Minor)** hardening / accuracy / test-harness gaps. None enables privilege escalation, MFA bypass, portal bypass, or cross-entity Storage access.

### W1G-001 — **P2 (Significant)** — Pre-Existing `SECURITY DEFINER` Inventory Handoff RPCs Lack Internal Caller Permission / Active-Principal Checks
- **File & Line:** `supabase/migrations/0060_inventory_restrictions_handoff.sql:385–578` (preserved by `0084:735–740`)
- **Status:** **CONFIRMED** (live-reproduced in PGlite)
- **Reproduction:** Authenticate as a **deactivated** account (or `factory_operator`) and run `SELECT public.inventory_consume_pending_receipts(1);`.
- **Expected Behavior:** Only active principals with inventory/goods-receipt posting authority (or `service_role`) may trigger GRN-to-inventory handoff.
- **Actual Behavior:** Executed with zero error (`[{ processed: 0 }]`). While it cannot fabricate stock (only idempotently processes already-`posted` GRNs), it permits unauthorized/revoked callers to trigger `SECURITY DEFINER` stock-lot creation and read returned `inventory_handoff_events` metadata.

### W1G-002 — **P2 (Significant — Defense-in-Depth Residual & Wave 1F Doc Inaccuracy)** — `public.profiles.profiles_select` Retains Raw `id = auth.uid()` Disjunct
- **File & Line:** `supabase/migrations/0024_phase_1_rls_policies.sql:56–63`
- **Status:** **CONFIRMED** (live-reproduced in PGlite `wave1g-independent-acceptance.test.ts` A4)
- **Reproduction:** Terminate an employee (`UPDATE public.employees SET employment_status = 'terminated'`), retain their pre-termination JWT, and execute `SELECT id FROM public.profiles WHERE id = auth.uid();`.
- **Expected Behavior:** Wave 1F (`03-WAVE-1F-INDEPENDENT-SECURITY-REVIEW.md`) reported `0` remaining raw `auth.uid()` policies. Ideally terminated/revoked sessions should only inspect account status through a narrow self-status RPC returning `{ account_status, status_reason }` rather than full `profiles` row access.
- **Actual Behavior:** Returns `1` row (own profile only; cannot view others, cannot mutate `profiles`, and gets `0` rows on `user_roles`, `notifications`, `account_activity`, `approval_limits`, `employees`, `documents`, and all operational tables). Note: `resolveCurrentPrincipal()` (`services/auth/resolve-principal.ts:48`) currently depends on this policy to surface specific lockout messages, so tightening it requires a paired app/RPC change.

### W1G-003 — **P2 (Significant)** — Unguarded `SECURITY DEFINER` Reference-Numbering Helpers & Cross-User `private.user_requires_mfa(uuid)` Callable by Deactivated/Any `authenticated` User
- **File & Line:** `0084_wave1b_security_hardening.sql:92–107, 735–740` (and legacy numbering migrations for `next_employee_number`, `next_inventory_reference`, `next_master_reference`, `next_procurement_reference`, `next_quality_reference`)
- **Status:** **CONFIRMED** (live-reproduced in PGlite)
- **Reproduction:** As a deactivated `authenticated` user, run:
  1. `SELECT private.next_inventory_reference('inventory_lot');` → returns `'PA-LOT-2026-000001'` (burns sequence counter!).
  2. `SELECT private.user_requires_mfa('<admin-uuid>'::uuid);` → returns `true` (enumerates whether another user UUID holds an `AD-03` privileged role).
- **Expected Behavior:** Numbering helpers should require `private.is_active_principal()` (or be restricted to `service_role`/triggers); `private.user_requires_mfa` should reject arbitrary cross-user probes from `authenticated` (or only evaluate `auth.uid()` when exposed to `authenticated`).

### W1G-004 — **P3 (Minor)** — `app/auth/callback/route.ts:13` Bypasses `sanitizeInternalRedirectPath()` and Encoded Protocol-Relative Patterns Are Not Normalized
- **File & Line:** `app/auth/callback/route.ts:13`, `lib/auth/redirect.ts:5–12`
- **Status:** **CONFIRMED** (source inspection)
- **Evidence:** `app/auth/callback/route.ts:13` checks only `next.startsWith("/") && !next.startsWith("//")` (omitting backslash and control-char checks, though prefixing `${origin}` keeps `NextResponse.redirect` same-origin). Additionally `lib/auth/redirect.ts` allows `/%2f/evil.com` and `/%5c/evil.com` (safe in modern browsers unless double-decoded, but recommended to reject `%2f`/`%5c` immediately after leading `/`).

### W1G-005 — **P3 (Minor)** — `app/api/audit-logs/export/route.ts:68` Still Logs Leftmost `x-forwarded-for`
- **File & Line:** `app/api/audit-logs/export/route.ts:68`
- **Status:** **CONFIRMED** (source inspection)
- **Evidence:** Uses `request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()` instead of `extractTrustedClientIp(request.headers)`. Affects audit-log IP metadata only (not rate limiting or authorization).

### W1G-006 — **P3 (Minor)** — `staff-records` `<uuid>/<filename>` Constraint Enforced in App Service Only, Not `storage.objects` RLS
- **File & Line:** `supabase/migrations/0086_wave1c_storage_and_documents.sql:220–228`, `0088:652–667`, `services/documents/storage.ts:44–52`
- **Status:** **CONFIRMED** (source inspection)
- **Evidence:** `wave1c_storage_insert` and `wave1c_storage_update` check `private.can_write_storage_bucket(bucket_id)` without validating `name` against `<uuid>/<filename>` when `bucket_id = 'staff-records'`. Only affects already-authorized HR writers invoking Supabase Storage directly rather than through `createSignedDocumentUploadUrl()`.

### W1G-007 — **P2 (Significant — Verification Harness Gap)** — Wave 1F Runtime Harnesses Cover Only a Subset of Full Wave 1G Tracks B, C & D Acceptance Criteria
- **File & Line:** `scripts/wave1f/verify-gotrue-mfa.mjs`, `scripts/wave1f/verify-storage-runtime.mjs`, `tests/e2e/wave1f-dual-portal.spec.ts`
- **Status:** **CONFIRMED** (source inspection)
- **Evidence:** Before executing full runtime acceptance on a Docker + Chromium workstation, expand the harnesses to cover: all 6 `AD-03` roles + ordinary role + invalid TOTP + live `/api/auth/mfa-audit` HTTP calls (Track B); two-entity `ENTITY` isolation + invalid MIME/size + `staff-records` prefix + `public.documents` pairing (Track C); and all 6 identities + cross-portal denial + logout/MFA/terminated + dark-mode reload + a11y + screenshots (Track D).
