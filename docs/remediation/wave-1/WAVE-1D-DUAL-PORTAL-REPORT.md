# Wave 1D — Dual-Portal Foundation & Design System Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Branch:** `remediation/wave-1` (local only — uncommitted, unpushed)  
**Workstream Gate:** **`WAVE_1D_ACCEPTANCE = PASS`**

---

## 1. Executive Summary

Wave 1D established the Management (`/management/**`) and Operations (`/operations/**`) dual-portal architecture, migrated all 126 `lucide-react` source files to `react-icons` with an ESLint enforcement ban, delivered Light & Dark emerald-branded themes with zero hydration mismatch, replaced stubbed Global Search (`DEF-016`) and Notifications (`DEF-014`) with live RLS-respecting implementations, hardened Dashboard error/pending-approval reporting (`DEF-015`), and eliminated the pre-existing `DataTable` ESLint warning (`DEF-019`).

---

## 2. Deliverables Implemented

| Requirement / Defect | Implementation Summary | Files | Verification |
|---|---|---|---|
| **Dual-Portal Architecture (`/management/**` & `/operations/**`, DEF-009)** | 1) Created `config/portals.config.ts` classifying all `176` mapped Management routes and `56` mapped Operations routes honestly into `LIVE` vs `SCHEDULED_FOR_LATER_WAVE` (zero fake placeholders).<br>2) Created server-side authorized portal layouts (`app/(dashboard)/management/layout.tsx` enforcing `portal.management.view`; `app/(dashboard)/operations/layout.tsx` enforcing `portal.operations.view`) isolating Operations-only roles from Management routes and vice versa.<br>3) Created `/management` and `/operations` landing dashboards + `PortalSwitcher` in `AppHeader` (segmented switcher for dual-portal roles; fixed portal badge for single-portal roles). | `config/portals.config.ts`<br>`app/(dashboard)/management/layout.tsx`<br>`app/(dashboard)/management/page.tsx`<br>`app/(dashboard)/operations/layout.tsx`<br>`app/(dashboard)/operations/page.tsx`<br>`components/layout/portal-switcher.tsx` | **PASS** (`wave1d-dual-portal-ui.test.ts` + `next build`) |
| **`react-icons` Migration & `lucide-react` Ban** | 1) Installed `react-icons` and uninstalled `lucide-react` from `package.json`.<br>2) Migrated all **126** `.ts`/`.tsx` files cleanly to `react-icons/lu` & `react-icons` (`IconType`).<br>3) Added ESLint `no-restricted-imports` error banning `lucide-react`. | `package.json`, `package-lock.json`, `eslint.config.mjs`, `126` component/page files | **PASS** (`0` `lucide-react` imports remaining, `tsc` + `eslint` + `next build` clean) |
| **Light & Dark Themes** | 1) Added `.dark` emerald/forest-slate semantic token overrides & `@custom-variant dark` in `app/globals.css`.<br>2) Added pre-paint theme bootstrap script + `suppressHydrationWarning` in `app/layout.tsx`.<br>3) Built React 19 `useSyncExternalStore`-based `ThemeToggle` in `AppHeader`. | `app/globals.css`<br>`app/layout.tsx`<br>`components/layout/theme-toggle.tsx` | **PASS** (`wave1d-dual-portal-ui.test.ts`, `eslint` 0 errors) |
| **DEF-016 (Live `Cmd/Ctrl+K` Global Search)** | Replaced disabled header placeholder with interactive `GlobalSearch` modal (`Cmd/Ctrl+K`, `Esc`) backed by authenticated `/api/search` querying ONLY permitted modules under PostgreSQL RLS (`employees`, `products`, `suppliers`, `customers`, `purchase_orders`, plus authorized routes). | `components/layout/global-search.tsx`<br>`app/api/search/route.ts`<br>`components/layout/app-header.tsx` | **PASS** (`tsc` + `eslint` + `wave1d-dual-portal-ui.test.ts` + `next build`) |
| **DEF-014 (Live Notifications UI)** | Replaced `ModulePlaceholder` on `/notifications` with real `public.notifications` queries (`services/notifications/notifications.ts`), mark-read / mark-all-read Server Actions, and live unread badge in `AppHeader` / `AppShell`. | `services/notifications/notifications.ts`<br>`app/(dashboard)/notifications/actions.ts`<br>`app/(dashboard)/notifications/page.tsx`<br>`components/layout/app-shell.tsx`<br>`components/layout/app-header.tsx` | **PASS** (`tsc` + `eslint` + `wave1d-dual-portal-ui.test.ts`) |
| **DEF-015 (Honest Dashboard DB Errors & Real Pending Approvals)** | Created `services/dashboard/summary.ts` querying real pending requisitions, delegations, and QA inspections under RLS, returning `total: null` + explicit `Alert` banner on DB failure instead of faking `0`. | `services/dashboard/summary.ts`<br>`app/(dashboard)/dashboard/page.tsx` | **PASS** (`tsc` + `next build`) |
| **DEF-019 (`DataTable` ESLint Warning)** | Added `"use no memo";` + documented inline annotation on TanStack Table's `useReactTable` in `components/tables/data-table.tsx`. | `components/tables/data-table.tsx` | **PASS** (`npm run lint` = **0 errors, 0 warnings**) |
