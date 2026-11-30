# Wave 1E — Track B: Real Local GoTrue & MFA Verification Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Scope:** `AD-03` (Mandatory Privileged MFA) & `DEF-003` (Session Revocation)  
**Track B Runtime Verdict:** **`BLOCKED` (`LOCAL_TOOLING_UNAVAILABLE`)**  
**Track B Design/Code Verdict:** **`FAIL — NOT ACCEPTED — REMEDIATION REQUIRED`** (2 confirmed P1 defects discovered via independent DB & source verification)

---

## 1. Runtime Infrastructure Status

- Real local Supabase Auth / GoTrue service requires `docker` + `supabase` CLI (`supabase start`).
- Preflight confirmed neither `docker` nor `supabase` CLI is installed in this sandbox (`LOCAL_TOOLING_UNAVAILABLE`).
- Per Section 5: PGlite simulations are **NOT** substituted for real GoTrue runtime proof. Every live GoTrue check below is recorded honestly as **`BLOCKED`**.

---

## 2. Verification Matrix

| Section | Check Item | Runtime Status | Static / PGlite Independent Finding |
|---|---|---|---|
| **5.1** | Exact 6 privileged roles (`requires_mfa = true`), no extra roles, tamper trigger blocks disabling | **PASS (DB)** | Verified in PGlite `A5` (`finance_manager`, `general_manager`, `managing_director`, `super_administrator`, `system_administrator`, `treasury_officer`). |
| **5.2** | Live GoTrue TOTP enrollment (`enroll`, QR, verify, factor status, AAL2 issuance) | **BLOCKED** | Requires real local GoTrue HTTP service. |
| **5.3** | Privileged login without MFA → redirect to `/auth/mfa-setup` or `/auth/mfa-verify` | **FAIL (CONFIRMED P1 — `W1E-002`)** | **TWO compounding P1 bugs block real privileged login:**<br>1) `0024_phase_1_rls_policies.sql:94–96` (`roles_select`) requires `private.is_active_profile()`, which `0084:134` rejects at `aal1` for `requires_mfa = true` users. Live PGlite proof (`W1E-002`) shows `public.roles` returns **0 rows** at `aal1`, so `resolveCurrentPrincipal()` computes `requiresMfa = false` and **never** returns `mfa_required`!<br>2) `app/(auth)/actions.ts:69–74` (`signInAction`) immediately calls `await supabase.auth.signOut()` whenever `resolution.status !== "authenticated"`, instead of redirecting to `/auth/mfa-setup` / `/auth/mfa-verify`! |
| **5.3** | Privileged DB operation without AAL2 denied; with AAL2 allowed | **PASS (DB) / BLOCKED (GoTrue JWT)** | Enforced in `private.current_profile_id()` (`0084:133–136`); live GoTrue-minted AAL2 JWT still **BLOCKED**. |
| **5.4** | Administrative factor recovery (`resetUserMfaFactors`) & non-self restriction | **BLOCKED (GoTrue) / PASS (static)** | `manage-account.ts:518–567` enforces `access.accounts.revoke`, blocks self-reset (`payload.userId === actor.user.id`), calls `admin.auth.admin.mfa.listFactors/deleteFactor`, revokes sessions, logs `account.mfa_reset`. However, `revokeAccountSessions()` has defect `W1E-005` below. |
| **5.4** | MFA Audit endpoint (`/api/auth/mfa-audit`) | **FAIL (CONFIRMED P2 — `W1E-008`)** | `app/api/auth/mfa-audit/route.ts:12–41` writes `account.mfa_enrolled` / `account.mfa_verified` to `audit_logs` for any `getUser()` caller **without verifying `aal === 'aal2'`** via `getAuthenticatorAssuranceLevel()`. |
| **5.5** | GoTrue administrative session & refresh-token revocation (`revokeAccountSessions`) | **BLOCKED (GoTrue) + FAIL (CONFIRMED P1 — `W1E-005`)** | `services/accounts/manage-account.ts:465–482` checks `if (typeof authAdmin.updateUserById === "function") { gotrueSignOutAttempted = true; }` as an **empty no-op** — it **never invokes any GoTrue Admin revocation API**, yet logs `gotrue_signout_attempted: true`! A revoked user holding a refresh token can mint a fresh JWT with `iat > sessions_valid_after`, completely defeating revocation! |
| **5.5** | Access-token `iat` enforcement in PostgreSQL (`sessions_valid_after`) | **PASS (PGlite)** | Verified in `A2` (`iat < cutoff` denied even after later login; `iat >= cutoff` allowed; missing `iat` denied). |

---

## 3. Exact Behavior & Remediation Prerequisites

- **Do NOT claim Track B passed.** Live GoTrue testing is **`BLOCKED`**, AND independent verification confirmed **two P1 defects (`W1E-002`, `W1E-005`)** plus **one P2 defect (`W1E-008`)** that MUST be remediated under a separate authorization before staging/Docker GoTrue verification can succeed.
