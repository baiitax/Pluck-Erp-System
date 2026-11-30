# Wave 1 — Defect Register Status Update

**Date:** 2026-11-29 (Africa/Lagos)  
**Branch:** `remediation/wave-1` (local only)

| Defect / Decision ID | Priority | Original Defect Summary | Wave 1 Status | Evidence / Residual Conditions |
|---|---|---|---|---|
| **DEF-023** | P1 | Phase numbering ambiguity (`Phase 01` vs `Pluck-Agro-ERP` Phases `0–5`) | **CLOSED (Wave 1A)** | Authoritative mapping in `docs/phase-01/README.md` & `PHASE-CROSS-REFERENCE.csv` |
| **DEF-024** | P1 | Non-standard dispositions in `requirements-traceability.csv` | **CLOSED (Wave 1A)** | All `239` `FT-001`–`FT-239` rows normalized (`0` taxonomy violations) |
| **DEF-025** | P1 | `DISC-06`–`DISC-09` grouped instead of individually reconciled | **CLOSED (Wave 1A)** | All `10/10` `DISC-01`–`DISC-10` individually itemized in `unresolved-decisions.md` |
| **DEF-026** | P2 | `11` Bootstrap HTML templates + `1` PHP stub `PG-238` misclassified | **CLOSED (Wave 1A)** | Reconciled in `docs/phase-01/06-application-design/route-inventory.md` |
| **DEF-003** | **P0** | Session revocation checked `lastSignInAt` only (no JWT `iat`, no DB RLS) | **REMEDIATED LOCALLY (Live GoTrue E2E BLOCKED)** | Enforced in PostgreSQL RLS (`0084`) & `resolve-principal.ts` via JWT `iat`; live GoTrue refresh-token test pending Docker/staging |
| **DEF-004** | **P0** | Terminated employee retained DB RLS access & lacked cascade | **CLOSED (Wave 1B)** | Enforced in `private.current_profile_id()` + `employees_cascade_termination` trigger (`0084`) |
| **DEF-010** | **P0/P1** | 5 of 7 RBAC scopes unimplemented in RLS | **CLOSED (Wave 1B)** | All 7 scopes (`GLOBAL`, `DEPARTMENT`, `OWN_RECORDS`, `ASSIGNED_RECORDS`, `LOCATION`, `WAREHOUSE`, `ENTITY`) implemented & tested in PGlite (`0084`) |
| **AD-03** | **P0** | Mandatory MFA for 6 privileged roles | **REMEDIATED LOCALLY (Live GoTrue E2E BLOCKED)** | `roles.requires_mfa` + trigger guard + DB RLS AAL2 gate + `/auth/mfa-setup` & `/auth/mfa-verify` + audited non-self recovery; live GoTrue TOTP E2E pending Docker/staging |
| **DEF-011** | P1 | Missing CSP/HSTS & fail-open proxy when env missing | **CLOSED (Wave 1B)** | Strict CSP & prod HSTS in `next.config.ts`; HTTP `503` fail-closed in `proxy.ts` |
| **DEF-012** | P1 | In-memory rate limiter + unverified `SECURITY DEFINER` grants | **CLOSED (Wave 1B)** | PostgreSQL `rate_limit_buckets` + `check_rate_limit` RPC + `RateLimitStore` + trusted IP extraction; **86/136** `SECURITY DEFINER` functions stripped of default `PUBLIC`/`anon` EXECUTE (`0` remaining) |
| **DEF-018** | P1 | 6 Phase 0/1 read services lacked internal `requirePermission()` | **CLOSED (Wave 1B)** | All 20 exports across all 6 read services guarded internally (`wave1b-security-services.test.ts`) |
| **DEF-006** | P1 | Missing private Supabase Storage buckets, RLS & signed URL service | **REMEDIATED LOCALLY (Live Storage HTTP BLOCKED)** | 4 private buckets (`0086`) + `public.documents` + `storage.objects` RLS + `/api/documents/signed-url`; live Storage HTTP binary test pending Docker/staging |
| **DEF-009** | P1 | Single-portal shell missing `/management/**` & `/operations/**` isolation | **CLOSED (Wave 1D)** | Server-guarded `/management/**` & `/operations/**` layouts, `PortalSwitcher`, honest `176`/`56` route classification |
| **DEF-014** | P2 | Notifications route was `ModulePlaceholder` | **CLOSED (Wave 1D)** | Live `public.notifications` feed, mark-read actions, topbar unread badge |
| **DEF-015** | P1/P2 | Dashboard lacked real pending approvals & honest DB-error signaling | **CLOSED (Wave 1D)** | Live `getPendingApprovalsSummary()` + explicit error `Alert` (never substitutes `0` on failure) |
| **DEF-016** | P2 | Global search was disabled placeholder | **CLOSED (Wave 1D)** | Interactive `Cmd/Ctrl+K` `GlobalSearch` + RLS-respecting `/api/search` |
| **DEF-019** | P2 | Pre-existing ESLint warning in `components/tables/data-table.tsx:47` | **CLOSED (Wave 1D)** | Resolved with `"use no memo";` + scoped rationale (`eslint` = `0` errors, `0` warnings) |
| **Q-01** | **P0 (Owner)** | Public legacy repo & exposed credentials | **OPEN — OWNER ACTION ONLY** | Strictly out of Wave 1 agent scope; never copied or touched |
| **Q-02..Q-15, AD-02, AD-04, DISC-01..10, Disputed BR-\*** | Deferred | Unresolved business/accounting/inventory decisions | **OPEN — BLOCKED FOR WAVE 2+** | Strictly preserved unresolved; zero disputed formulas/views/RPCs added in Wave 1 |
