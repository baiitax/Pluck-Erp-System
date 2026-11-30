# Wave 1G — Track D: Authenticated Playwright E2E Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Overall Track D Status:** **`BLOCKED BY INFRASTRUCTURE (NOT EXECUTED)`**

---

## 1. Blocker Reasons

1. **No Browser Binary:** Chromium/Firefox are not installed (`~/.cache/ms-playwright` absent; `which chromium google-chrome firefox` empty).
2. **No Local Supabase Auth Runtime:** Per Wave 1G Section 8, *"Use the actual local application and local Supabase authentication. Do not use mocked authentication as a substitute."* Because Docker and Supabase CLI are absent, no real local Supabase Auth/DB runtime exists to authenticate the Next.js server against.

Per Wave 1G governance: **Track D is NOT claimed passed, and mocked authentication was NOT substituted.**

---

## 2. Independent Pre-Execution Audit of Portal Guards & `tests/e2e/wave1f-dual-portal.spec.ts`

### Static Portal Isolation Verification (Executed in `wave1g-independent-acceptance.test.ts` D2)
- `proxy.ts`: Redirects unauthenticated visitors away from all non-public routes (`/management`, `/operations`, `/dashboard`, etc.) to `/login?next=...`, and fails closed with HTTP `503` in production if environment variables are missing.
- `app/(dashboard)/layout.tsx`: Calls `resolveCurrentPrincipal()`; redirects `no_session` → `/login`, `mfa_required` → `/auth/mfa-setup` or `/auth/mfa-verify`, and renders access-denied error state for inactive/revoked/terminated profiles.
- `app/(dashboard)/management/layout.tsx` & `management/page.tsx`: Enforce `requireActiveProfile()` + `portal.management.view` on the server boundary (`requirePermission("portal.management.view")` in page).
- `app/(dashboard)/operations/layout.tsx` & `operations/page.tsx`: Enforce `requireActiveProfile()` + `portal.operations.view` on the server boundary (`requirePermission("portal.operations.view")` in page).
- `0085_seed_wave1_permissions_and_grants.sql`: Operational-only roles (`factory_operator`, `storekeeper`, `factory_supervisor`, `quality_control_officer`, `logistics_officer`, `procurement_officer`) receive `portal.operations.view` ONLY; finance/management-only roles (`finance_officer`, `finance_manager`, `treasury_officer`, `sales_officer`, `management_officer`, `system_administrator`) receive `portal.management.view` ONLY.

### Sub-Track Status & Harness Coverage Gaps (`W1G-007`)

| Sub-Track | Live Runtime Status | Harness Coverage in `tests/e2e/wave1f-dual-portal.spec.ts` |
|---|---|---|
| **D1 — 6 Disposable Test Identities** | `BLOCKED BY INFRASTRUCTURE` | Only accepts `W1F_MGMT_EMAIL`/`W1F_MGMT_PASSWORD` (1 identity); missing automated provisioning/tests for ordinary, operations-only, privileged MFA, unauthorized, and terminated identities (`W1G-007`). |
| **D2 — Portal Isolation (`/management/**`, `/operations/**`)** | `BLOCKED BY INFRASTRUCTURE` | Tests unauthenticated redirects to `/login` and authenticated `/management` access; does not yet test an operations-only user hitting `/management` or a finance-only user hitting `/operations` (`W1G-007`). |
| **D3 — Full Auth Flows (Login, Logout, Expiry, Refresh, Reset, MFA, Terminated)** | `BLOCKED BY INFRASTRUCTURE` | Tests login only; logout, password reset, MFA setup/verify UI flow, and terminated denial are not yet scripted (`W1G-007`). |
| **D4 — Operational Behavior (Search RLS, Notifications, Approvals, DB Errors)** | `BLOCKED BY INFRASTRUCTURE` | Tests Cmd/Ctrl+K modal open and `/notifications` heading; does not verify RLS filtering of cross-role search results or unauthorized approval denial (`W1G-007`). |
| **D5 — UI Quality (Viewports, Light/Dark, Keyboard/A11y, Console, Screenshots)** | `BLOCKED BY INFRASTRUCTURE` | Tests `1440x900`, `768x1024`, `390x844` horizontal overflow and login console errors; does not yet toggle dark/light mode across reload, verify focus visibility/labels, or capture screenshots (`W1G-007`). |

---

## 3. Reproducible Execution Command (Docker + Chromium Workstation)

```bash
cd /home/user/pluck-agro-erp
npx playwright install chromium
supabase start && supabase db reset
# Terminal 1: npm run dev (pointed at http://127.0.0.1:54321)
# Terminal 2:
WAVE1F_LOCAL_E2E=1 \
NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321" \
W1F_MGMT_EMAIL="<disposable-local-mgmt-user>" \
W1F_MGMT_PASSWORD="<disposable-local-password>" \
npx playwright test tests/e2e/wave1f-dual-portal.spec.ts
```
