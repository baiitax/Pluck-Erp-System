# Wave 1 — Complete Change Inventory

**Date:** 2026-11-29 (Africa/Lagos)  
**App Repository:** `/home/user/pluck-agro-erp` (branch `remediation/wave-1`, HEAD untouched at `68302a64725b464b8ecd93f40f6e6ff6fc073ed1` — **0 commits, 0 pushes, 0 deploys**)

---

## 1. Documentation Repository Changes (`/home/user/docs/`)

### Surgical Phase 01 Repairs (Wave 1A Only)
1. `/home/user/docs/phase-01/README.md` — Authoritative phase cross-reference (`DEF-023`)
2. `/home/user/docs/phase-01/01-functional-requirements/requirements-traceability.csv` — Normalized all `239` `FT-001`–`FT-239` rows with `disposition_rationale` (`DEF-024`)
3. `/home/user/docs/phase-01/10-decisions/unresolved-decisions.md` — Individually itemized `DISC-01`–`DISC-10` (`DEF-025`)
4. `/home/user/docs/phase-01/06-application-design/route-inventory.md` — Reconciled `11` Bootstrap HTML templates + `1` PHP stub `PG-238` (`DEF-026`)

### Wave 1 Execution Reports (`/home/user/docs/remediation/wave-1/` — 13 Deliverables)
1. `BASELINE-EXECUTION-REPORT.md`
2. `WAVE-1A-REPORT.md`
3. `PHASE-CROSS-REFERENCE.csv`
4. `FEATURE-TAXONOMY-VALIDATION.md`
5. `DISCOVERY-RECONCILIATION.md`
6. `ROUTE-INVENTORY-CORRECTIONS.md`
7. `WAVE-1B-SECURITY-REPORT.md`
8. `WAVE-1C-DATABASE-STORAGE-REPORT.md`
9. `WAVE-1D-DUAL-PORTAL-REPORT.md`
10. `WAVE-1-TEST-RESULTS.md`
11. `WAVE-1-DEFECT-REGISTER.md`
12. `WAVE-1-CHANGE-INVENTORY.md`
13. `WAVE-1-FINAL-ACCEPTANCE-REPORT.md`

*(Historical audit packages `/home/user/docs/phase-00/`, `/home/user/docs/project-review/`, Stage A, and Stage C remain completely untouched.)*

---

## 2. Application Repository Changes (`/home/user/pluck-agro-erp/` — 181 Pre-Wave-1E Uncommitted Files)

> **Wave 1F Addendum (`W1E-013`):** Independent verification via `git status --short --untracked-files=all` confirmed the exact pre-Wave-1E inventory was **151** modified tracked files + **30** untracked new files = **181** files (the earlier `147` / `177` figure came from `git status --short` collapsing 4 untracked directories).

### New SQL Migrations (`4` files — Existing `0001`–`0083` Untouched)
- `supabase/migrations/0084_wave1b_security_hardening.sql`
- `supabase/migrations/0085_seed_wave1_permissions_and_grants.sql`
- `supabase/migrations/0086_wave1c_storage_and_documents.sql`
- `supabase/migrations/0087_wave1c_non_disputed_foundations.sql`

### New Application, Security, Storage & Dual-Portal Modules (`21` files)
- `lib/auth/jwt.ts`
- `lib/storage/buckets.ts`
- `config/portals.config.ts`
- `services/documents/storage.ts`
- `services/notifications/notifications.ts`
- `services/dashboard/summary.ts`
- `app/(auth)/auth/mfa-setup/page.tsx`
- `app/(auth)/auth/mfa-verify/page.tsx`
- `app/api/auth/mfa-audit/route.ts`
- `app/api/documents/signed-url/route.ts`
- `app/api/search/route.ts`
- `app/(dashboard)/management/layout.tsx`
- `app/(dashboard)/management/page.tsx`
- `app/(dashboard)/operations/layout.tsx`
- `app/(dashboard)/operations/page.tsx`
- `app/(dashboard)/notifications/actions.ts`
- `components/auth/mfa-setup-form.tsx`
- `components/auth/mfa-verify-form.tsx`
- `components/layout/global-search.tsx`
- `components/layout/portal-switcher.tsx`
- `components/layout/theme-toggle.tsx`

### New Automated Test Suites (`5` files)
- `tests/database/wave1b-security.test.ts`
- `tests/database/wave1c-storage-foundations.test.ts`
- `tests/unit/wave1b-security-services.test.ts`
- `tests/unit/wave1c-storage-service.test.ts`
- `tests/unit/wave1d-dual-portal-ui.test.ts`

### Modified Existing Files (`147` files)
- **Core Auth, Authorization, Security & Config (`21` files):** `types/database.types.ts`, `types/auth.types.ts`, `lib/permissions/definitions.ts`, `lib/security/rate-limit.ts`, `services/auth/resolve-principal.ts`, `services/authorization/require-permission.ts`, `services/accounts/manage-account.ts`, `services/departments/get-departments.ts`, `services/employees/get-employees.ts`, `services/users/get-users.ts`, `services/roles/get-roles.ts`, `services/permissions/get-permissions.ts`, `services/audit/get-audit-events.ts`, `next.config.ts`, `proxy.ts`, `eslint.config.mjs`, `package.json`, `package-lock.json`, `app/globals.css`, `app/layout.tsx`, `app/(dashboard)/layout.tsx`, `tests/helpers/pglite.ts`, `tests/unit/permissions.test.ts` (note: overlaps with UI files below).
- **UI Shell, Dashboard, Notifications, DataTable & `lucide-react` → `react-icons` Migration (`126` files):** Every `.ts`/`.tsx` file previously importing `lucide-react` cleanly migrated to `react-icons/lu` / `react-icons`, plus `components/tables/data-table.tsx`, `components/layout/app-header.tsx`, `components/layout/app-shell.tsx`, `app/(dashboard)/dashboard/page.tsx`, and `app/(dashboard)/notifications/page.tsx`.
