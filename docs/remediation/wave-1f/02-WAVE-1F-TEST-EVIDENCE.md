# Wave 1F — Automated Test & Verification Evidence

**Date:** 2026-11-29 (Africa/Lagos)  
**Repository:** `/home/user/pluck-agro-erp` (branch `remediation/wave-1`, HEAD `68302a64725b464b8ecd93f40f6e6ff6fc073ed1`)

---

## 1. Full Local Verification Gate Results (Post-Wave 1F)

| Verification Command | Wave 1E Result | Wave 1F Actual Result | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | PASS (`0` errors) | **PASS (`0` errors)** | 1/1 | 0 | 0 | `3.97s` |
| `npm run lint` (`eslint .`) | PASS (`0` err, `0` warn) | **PASS (`0` errors, `0` warnings)** | 1/1 | 0 | 0 | `22.72s` |
| `npm run test:unit` (Vitest unit) | PASS (`16` files, `202/202`) | **PASS (`17` files, `209/209`)** | **209** | **0** | **0** | `4.10s` |
| `npm run test:database` (Vitest PGlite) | Existing `166/166` PASS; Wave 1E `5/9` **FAIL** | **PASS (`11` files, `184/184`)** | **184** | **0** | **0** | `51.19s` |
| `npm run build` (`next build`) | PASS (`142` routes) | **PASS (`142` routes)** | 1/1 | 0 | 0 | `32.52s` |

---

## 2. Before vs. After Proof on Wave 1E Adversarial Security Suite

File: `tests/database/wave1e-independent-verification.test.ts` (security assertions preserved **unweakened**):

| Test Case | Wave 1E (Pre-Fix) | Wave 1F (Post-0088) |
|---|---|---|
| `A1` — Migrations `0001`–`0088` + 100% RLS | PASS | **PASS** |
| `A2` — Session invalidation (`+1s`, missing `iat`, non-resurrection, deactivation) | PASS | **PASS** |
| `A3` — Employee termination cascade, rollback atomicity, audit immutability | PASS | **PASS** |
| `A4` — 7 RBAC scopes (SELECT/INSERT/cross-scope/missing-assignment/anon) | PASS | **PASS** |
| `A5` — Exact 6 privileged MFA roles & tamper guard | PASS | **PASS** |
| `W1E-001` [P0] — Block `authenticated` on `private.seed_role_permissions` | **FAIL** | **PASS** |
| `W1E-002` [P1] — AAL1 privileged role `requires_mfa` resolution | **FAIL** | **PASS** |
| `W1E-003` [P1] — Terminated user denied `notifications` & `profiles` update | **FAIL** | **PASS** |
| `W1E-004` [P2] — Block `factory_operator` on `public.procurement_notify_approvers` | **FAIL** | **PASS** |

---

## 3. New Wave 1F Regression Suites (`+16` Tests)

- `tests/database/wave1f-remediation.test.ts` — **`9/9 PASS`** (`0088` `SECURITY DEFINER` audit, `W1E-001`, `W1E-002` + AAL1 operational denial + revoked AAL1 denial, `W1E-003` across 6 tables, `W1E-004` positive & negative, `W1E-005` `service_role`-only `admin_revoke_user_sessions` + `auth.sessions`/`auth.refresh_tokens` deletion, `W1E-007` `WAREHOUSE` write isolation, `W1E-009` `ENTITY` Storage parity, `W1E-011` `access.accounts.revoke`-only granularity).
- `tests/unit/wave1f-remediation.test.ts` — **`7/7 PASS`** (`W1E-002` `signInAction` MFA redirect, `W1E-005` real RPC + ban-cycle fallback, `W1E-006` distributed rate limiter + trusted IP wiring, `W1E-008` `/api/auth/mfa-audit` AAL2 verification, `W1E-009` Storage service checks, `W1E-010` PostgREST filter sanitizer, `W1E-012` redirect sanitizer across all 4 MFA files).

---

## 4. External Runtime Verification Status (Honest Reporting — NOT Claimed Passed)

Because `docker`, `supabase` CLI, `psql`, and Chromium remain unavailable in this local sandbox, the following live runtime tracks are **READY FOR EXECUTION** (turnkey scripts delivered in `scripts/wave1f/` and `tests/e2e/wave1f-dual-portal.spec.ts`) but remain strictly **`BLOCKED (NOT YET EXECUTED)`**:
- **Track B:** Real local Supabase GoTrue TOTP / AAL2 / Refresh-Token E2E (`scripts/wave1f/verify-gotrue-mfa.mjs`) — **`BLOCKED`**.
- **Track C:** Real local Supabase Storage HTTP binary upload / SHA-256 download / expiry (`scripts/wave1f/verify-storage-runtime.mjs`) — **`BLOCKED`**.
- **Track D:** Real authenticated Playwright Chromium E2E (`tests/e2e/wave1f-dual-portal.spec.ts`) — **`BLOCKED`**.
