# Wave 1G — Track B: Real GoTrue & MFA Runtime Acceptance Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Overall Track B Status:** **`BLOCKED BY INFRASTRUCTURE (NOT EXECUTED)`**

---

## 1. Blocker Reason

Real local Supabase Auth (`gotrue`) requires Docker Engine + Supabase CLI (`supabase start`). Neither is installed in this sandbox (`00-PREFLIGHT-AND-ENVIRONMENT-REPORT.md`), global software installation is prohibited without authorization, and `1.9 GiB` RAM / `0 B` swap cannot host the Supabase container stack.

Per Wave 1G governance: **Track B is NOT claimed passed.**

---

## 2. Independent Pre-Execution Audit of `scripts/wave1f/verify-gotrue-mfa.mjs`

| Criterion | Assessment | Notes |
|---|---|---|
| **Localhost-Only Safety Guard** | **PASS** | `assertLocalUrl()` parses `NEXT_PUBLIC_SUPABASE_URL` and hard-aborts unless hostname is strictly `127.0.0.1`, `localhost`, or `::1`. |
| **Secret Safety** | **PASS** | Never prints passwords, tokens, or raw TOTP base32 secrets; uses ephemeral random test password & cleans up disposable user in `finally`. |
| **Coverage vs. Wave 1G Track B (`B1`–`B5`)** | **PARTIAL (`W1G-007`, P2)** | See gaps below. |

### Sub-Track Status Breakdown

| Sub-Track | Live Runtime Status | Static / PGlite / Unit Supporting Evidence | Harness Coverage Gap (`W1G-007`) |
|---|---|---|---|
| **B1 — All 6 Approved Privileged Roles + Ordinary Role** | `BLOCKED BY INFRASTRUCTURE` | PGlite verified all 6 roles have `requires_mfa = true` and `factory_operator` has `requires_mfa = false`. | `verify-gotrue-mfa.mjs` only exercises `super_administrator` (`1/6` roles); does not exercise the remaining 5 privileged roles or an ordinary non-MFA role against live GoTrue. |
| **B2 — Real TOTP Enrollment & AAL2 Elevation** | `BLOCKED BY INFRASTRUCTURE` | `app/(auth)/actions.ts` preserves AAL1 session and redirects to `/auth/mfa-setup` or `/auth/mfa-verify`; `mfa-setup-form.tsx` and `mfa-verify-form.tsx` invoke `challengeAndVerify`. | `verify-gotrue-mfa.mjs` tests valid TOTP enrollment & AAL2 elevation for `super_administrator`, but does not test invalid/expired TOTP code rejection or Next.js `signInAction` redirect live. |
| **B3 — MFA Bypass Attempts** | `BLOCKED BY INFRASTRUCTURE` | `resolveCurrentPrincipal()`, `DashboardLayout`, `requireActiveProfile()`, and PostgreSQL RLS (`current_profile_id`) fail closed at AAL1. | `verify-gotrue-mfa.mjs` tests `departments` DB denial at AAL1; does not test direct `/management` HTTP navigation, privileged API calls at AAL1, role downgrade, or unauthorized admin MFA factor deletion. |
| **B4 — Real GoTrue Session & Refresh-Token Revocation** | `BLOCKED BY INFRASTRUCTURE` | `services/accounts/manage-account.ts` invokes `admin.rpc("admin_revoke_user_sessions")` (`0088` deletes `auth.refresh_tokens` + `auth.sessions`) with `updateUserById({ ban_duration: "1s" -> "none" })` fallback; PGlite verified RPC row deletion. | `verify-gotrue-mfa.mjs` invokes `admin.rpc("admin_revoke_user_sessions")` directly and asserts `refreshSession({ refresh_token })` fails, rather than invoking the Next.js `revokeAccountSessions()` workflow end-to-end. |
| **B5 — Audit Evidence & `/api/auth/mfa-audit`** | `BLOCKED BY INFRASTRUCTURE` | Unit tests verified `/api/auth/mfa-audit` checks `getAuthenticatorAssuranceLevel()` `currentLevel === "aal2"` and returns HTTP `403` at AAL1. | `verify-gotrue-mfa.mjs` does not send live HTTP requests to `/api/auth/mfa-audit` at AAL1 vs AAL2. |

---

## 3. Reproducible Execution Command (Docker Workstation)

```bash
cd /home/user/pluck-agro-erp
supabase start && supabase db reset
export NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="<local-anon-key-from-supabase-status>"
export SUPABASE_SERVICE_ROLE_KEY="<local-service-role-key-from-supabase-status>"
node scripts/wave1f/verify-gotrue-mfa.mjs
```
