# Wave 1G — Local Change Inventory

**Date:** 2026-11-29 (Africa/Lagos)  
**Repository:** `/home/user/pluck-agro-erp`  
**Branch:** `remediation/wave-1`  
**Starting HEAD:** `68302a64725b464b8ecd93f40f6e6ff6fc073ed1`  
**Current HEAD:** `68302a64725b464b8ecd93f40f6e6ff6fc073ed1` (**UNCHANGED — ZERO COMMITS**)

---

## 1. Strict Verification-Only Preservation Proof

- **Application Code (`app/`, `components/`, `lib/`, `services/`, `config/`, `types/`, `proxy.ts`):** **`0` files modified by Wave 1G.**
- **Database Migrations (`supabase/migrations/0001`–`0088`):** **`0` files added or modified by Wave 1G.**
- **Existing Tests (`tests/` pre-Wave 1G, including Wave 1, Wave 1E, and Wave 1F suites):** **`0` files modified or weakened by Wave 1G.**
- **Package Manifests (`package.json`, `package-lock.json`):** **`0` modifications** (`npm ci` only restored untracked `node_modules/`).
- **Prior Reports (`docs/remediation/wave-1/`, `wave-1e/`, `wave-1f/`):** **`0` files modified by Wave 1G.**

---

## 2. Verification-Only Artifacts Added in Wave 1G (Uncommitted & Local Only)

### Verification-Only Test Files Added Inside `/home/user/pluck-agro-erp/` (`2` Files)
1. `tests/database/wave1g-independent-acceptance.test.ts` — `6` independent PGlite supporting tests covering `A1` (88-migration monotonic sequence + catalog invariants), `A2` (actual invocation attempts on privileged internal `SECURITY DEFINER` functions across `anon`/`authenticated`/AAL2/`service_role`), `A3` (all 6 `AD-03` roles at AAL1 vs AAL2 + exact `+1s`/missing/malformed JWT `iat` boundaries), `A4` (employee termination cascade + pre-termination JWT denial + honest `W1G-002` observation), `A5` (`LOCATION`/`WAREHOUSE`/`ENTITY`/`DEPARTMENT` + assignment revocation), and `A6`/`A7` (`check_rate_limit` atomicity & `procurement_notify_approvers` RBAC).
2. `tests/unit/wave1g-independent-acceptance.test.ts` — `5` independent unit security tests covering `A6` (`extractTrustedClientIp` spoofing resistance & distributed store), `A8` (PostgREST search fuzzing & redirect fuzzing), `C4` (Storage path/MIME/size/TTL validation), and `D2` (static portal layout & `0085` role-separation check).

### Wave 1G Acceptance Reports Added Under `/home/user/docs/remediation/wave-1g/` (`10` Files)
1. `00-PREFLIGHT-AND-ENVIRONMENT-REPORT.md`
2. `01-POSTGRESQL-MIGRATION-AND-SECURITY-REPORT.md`
3. `02-GOTRUE-MFA-RUNTIME-REPORT.md`
4. `03-STORAGE-RUNTIME-REPORT.md`
5. `04-PLAYWRIGHT-AUTHENTICATED-E2E-REPORT.md`
6. `05-FULL-REGRESSION-REPORT.md`
7. `06-INDEPENDENT-SECURITY-REVIEW.md`
8. `07-DEFECT-AND-BLOCKER-REGISTER.md`
9. `08-LOCAL-CHANGE-INVENTORY.md`
10. `WAVE-1G-FINAL-ACCEPTANCE-REPORT.md`
