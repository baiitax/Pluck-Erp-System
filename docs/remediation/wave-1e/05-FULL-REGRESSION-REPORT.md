# Wave 1E — Track E: Full Regression Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Repository:** `/home/user/pluck-agro-erp` (branch `remediation/wave-1`, HEAD `68302a64725b464b8ecd93f40f6e6ff6fc073ed1`)  
**Track E Verdict:** **Existing Wave 1 Suites: `PASS` | New Wave 1E Adversarial Verification Suite: `FAIL` (4 confirmed security defects)**

---

## 1. Existing Project Gates (Re-Run Untouched Without Weakening Tests)

| Command | Wave 1 Reported Baseline | Wave 1E Actual Run | Passed | Failed | Skipped | Duration | Status |
|---|---|---|---|---|---|---|---|
| `npm run typecheck` | PASS (`0` errors) | `0` TypeScript errors | 1/1 | 0 | 0 | `27.68s` | **PASS** |
| `npm run lint` | PASS (`0` errors, `0` warnings) | `0` errors, `0` warnings | 1/1 | 0 | 0 | `24.84s` | **PASS** |
| `npm run test:unit` | PASS (`16` files, `202/202`) | `16` files, `202/202` passed | 202 | 0 | 0 | `4.29s` | **PASS** |
| `npm run test:database` (pre-1E suites) | PASS (`9` files, `166/166`) | `9` files, `166/166` passed | 166 | 0 | 0 | `43.17s` | **PASS** |
| `npm run build` | PASS (`142` routes) | Next.js 16.4.6 production build succeeded (`142` routes) | 1/1 | 0 | 0 | `10.17s` | **PASS** |

---

## 2. New Wave 1E Independent Verification Suite

**Command:** `npx vitest run --project database tests/database/wave1e-independent-verification.test.ts`  
**Duration:** `4.47s` (`5 passed | 4 failed | 0 skipped`)

| Test ID | Assertion Scope | Result | Defect / Evidence |
|---|---|---|---|
| `A1` | All 87 migrations (`0001`–`0087`) from empty DB + RLS on 100% of `public` tables | **PASS** | `0` tables without RLS |
| `A2` | Session invalidation (`+1s` boundary, missing `iat`, non-resurrection after later login, deactivation) | **PASS** | Exact `>=` boundary verified |
| `A3` | Employee termination cascade, transaction rollback atomicity, historical retention, immutable audit | **PASS** | Rollback leaves clean state |
| `A4` | RBAC scopes (`WAREHOUSE`, `DEPARTMENT`, `SELECT`/`INSERT`, cross-scope, missing assignment, invalid FK, anon) | **PASS** | All negative/positive assertions passed |
| `A5` | Exact 6 approved privileged MFA roles + tamper guard blocking `requires_mfa = false` | **PASS** | Exact 6 roles matched |
| `W1E-001` | **[P0]** Low-privilege `authenticated` (`factory_operator`) MUST NOT execute `private.seed_role_permissions` | **FAIL** | Succeeded without error & escalated privileges (`0084:735–740`) |
| `W1E-002` | **[P1]** Privileged AAL1 user MUST resolve own `public.roles.requires_mfa` for MFA redirect | **FAIL** | Returned `0` rows due to `roles_select` requiring `is_active_profile()` (`0024:94–96`) |
| `W1E-003` | **[P1]** Terminated employee MUST NOT read/update `notifications` or update `profiles` | **FAIL** | Returned `1` notification & allowed `profiles.display_name` update (`0050:507–514`, `0024:66–69`) |
| `W1E-004` | **[P2]** Unauthorized `factory_operator` MUST NOT inject notifications via `public.procurement_notify_approvers` | **FAIL** | RPC executed without internal permission check |

---

## 3. Blocked External Runtime Suites

- Real local GoTrue TOTP / AAL2 / Refresh-Token E2E: **`BLOCKED`** (`LOCAL_TOOLING_UNAVAILABLE`)
- Real local Supabase Storage HTTP Binary Upload / Signed Download / Expiry E2E: **`BLOCKED`** (`LOCAL_TOOLING_UNAVAILABLE`)
- Real Authenticated Playwright Browser E2E: **`BLOCKED`** (`LOCAL_TOOLING_UNAVAILABLE`)

---

## 4. Note on Test Suite Health

Because `tests/database/wave1e-independent-verification.test.ts` is kept uncommitted as a verification artifact proving 4 real database security failures (`W1E-001`–`W1E-004`), running `npm run test:database` while those defects remain unfixed will report `9` original files PASS (`166/166`) and `1` Wave 1E file FAIL (`5/9`). **Per Section 2.3 & 13, neither existing tests nor application code were altered to hide these failures.**
