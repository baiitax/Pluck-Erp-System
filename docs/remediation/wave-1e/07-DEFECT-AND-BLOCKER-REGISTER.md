# Wave 1E — Defect & Blocker Register

**Date:** 2026-11-29 (Africa/Lagos)  
**Policy:** Per Wave 1E Section 9 & 13, NO defects were fixed during this verification-only engagement.

---

## 1. Confirmed Wave 1 Defects Requiring Remediation

| ID | Severity | Track / Wave | Location | Defect Summary | Proof Method | Status |
|---|---|---|---|---|---|---|
| **W1E-001** | **P0** | Track A / Wave 1B | `supabase/migrations/0084_wave1b_security_hardening.sql:713–742` | Global loop grants `EXECUTE` on `private.seed_role_permissions(text, text[])` to `authenticated`, enabling full privilege escalation by `factory_operator`. | **FAIL** in PGlite (`wave1e-independent-verification.test.ts`) | **OPEN — REMEDIATION REQUIRED** |
| **W1E-002** | **P1** | Track A & B / Wave 1B | `0024:94–96`, `0084:133–136`, `resolve-principal.ts:186`, `app/(auth)/actions.ts:69–74` | Privileged `aal1` login returns `0` rows from `public.roles` (`requiresMfa = false`), and `signInAction` signs user out instead of redirecting to `/auth/mfa-setup` or `/auth/mfa-verify`. | **FAIL** in PGlite + source trace | **OPEN — REMEDIATION REQUIRED** |
| **W1E-003** | **P1** | Track A / Wave 1B & 1D | `0024:56–69, 139–141, 156–158`, `0050:507–514` | Terminated / revoked users retain RLS access to read/update `public.notifications`, update `public.profiles.display_name`, and read `account_activity`/`approval_limits`. | **FAIL** in PGlite | **OPEN — REMEDIATION REQUIRED** |
| **W1E-005** | **P1** | Track B / Wave 1B | `services/accounts/manage-account.ts:465–482` | `revokeAccountSessions()` never invokes GoTrue Admin revocation (empty `typeof` no-op) yet logs `gotrue_signout_attempted: true`; refresh tokens can mint fresh JWTs bypassing `sessions_valid_after`. | Source inspection | **OPEN — REMEDIATION REQUIRED** |
| **W1E-006** | **P1** | Track E / Wave 1B | `app/(auth)/actions.ts:7, 24, 48, 105` | `signInAction` & `requestPasswordResetAction` still use in-memory `checkRateLimit()` and spoofable leftmost `X-Forwarded-For`; Wave 1B's distributed RPC limiter & `extractTrustedClientIp()` are unwired. | Source inspection | **OPEN — REMEDIATION REQUIRED** |
| **W1E-004** | **P2** | Track A / Wave 1B & 1D | `0048_procurement_support.sql`, `0084:735–740` | `public.procurement_notify_approvers` & `private.notify_permission_holders` allow any `authenticated` user to inject spoofed notifications into admin inboxes. | **FAIL** in PGlite | **OPEN — REMEDIATION REQUIRED** |
| **W1E-007** | **P2** | Track A / Wave 1B | `0084:513–578` | 7-scope helpers are wired onto `SELECT` (10 tables) and `dispatches` `INSERT`, leaving `UPDATE`/`DELETE` and 7 operational tables `GLOBAL`-only. | `pg_policies` audit | **OPEN — REMEDIATION REQUIRED** |
| **W1E-008** | **P2** | Track B / Wave 1B | `app/api/auth/mfa-audit/route.ts:12–41` | Logs AAL2 `mfa_enrolled` / `mfa_verified` audit events without verifying `currentLevel === "aal2"`. | Source inspection | **OPEN — REMEDIATION REQUIRED** |
| **W1E-009** | **P2** | Track C / Wave 1C | `services/documents/storage.ts`, `0086:40–106, 200–245` | `ENTITY`-scoped document access mismatch between `public.documents` and `storage.objects`; missing `storage.objects` `UPDATE` policy & upload/metadata coupling. | Source & SQL inspection | **OPEN — REMEDIATION REQUIRED** |
| **W1E-010** | **P2** | Track D / Wave 1D | `app/api/search/route.ts:44` | `.or()` filter sanitization omits `(`, `)`, and `.`. | Source inspection | **OPEN — REMEDIATION REQUIRED** |
| **W1E-011** | **P2** | Track A / Wave 1B | `0024:72–84`, `guard_profile_privileged_columns()` | Role holding only `access.accounts.revoke` cannot update `profiles.sessions_valid_after` under RLS/trigger. | `pg_proc`/`pg_policies` inspection | **OPEN — REMEDIATION REQUIRED** |
| **W1E-012** | **P3** | Track B / Wave 1B | `mfa-setup/page.tsx:16`, `mfa-verify/page.tsx:16`, `mfa-*-form.tsx` | Protocol-relative `//evil.com` redirect not rejected (`!nextPath.startsWith("//")` missing). | Source inspection | **OPEN** |
| **W1E-013** | **INFO** | Docs / Wave 1 | `docs/remediation/wave-1/WAVE-1-CHANGE-INVENTORY.md` | Reported `147` modified tracked files instead of actual `151` (`git status --short` collapsed untracked directories). | `git status --untracked-files=all` | **LOGGED** |

---

## 2. Infrastructure Runtime Blockers

| Blocker ID | Affected Track(s) | Blocker Description | Resolution Requirement |
|---|---|---|---|
| **BLK-001** | Track B (GoTrue/MFA), Track C (Storage HTTP API), Track D (Authenticated E2E) | `docker`, `supabase` CLI, and `psql`/`postgres` are not installed in this sandbox (`LOCAL_TOOLING_UNAVAILABLE`). | Execute on a Docker-enabled local workstation / CI runner using `supabase start`. |
| **BLK-002** | Track D (Playwright E2E) | No browser binary (`chromium`/`firefox`) installed in sandbox (`~/.cache/ms-playwright` absent). | Run `npx playwright install chromium` in Dockerized local verification environment. |
| **Q-01** | Owner Governance | Public legacy repository & exposed credentials. | Strictly Owner-controlled; untouched. |
| **Q-02..Q-15, AD-02, AD-04, DISC-01..10** | Wave 2+ Governance | Unresolved business/accounting/inventory decisions. | Strictly unresolved; untouched. |
