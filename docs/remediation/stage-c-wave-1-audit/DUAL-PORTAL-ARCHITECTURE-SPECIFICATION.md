# Workstream B — Dual-Portal Application Architecture Specification (`DEF-006`)

**Baseline Verified (`baiitax/Pluck-Agro-ERP @ 68302a6`):** `135` `page.tsx` routes (`1` root, `3` `(auth)`, `131` inside a single `app/(dashboard)/` route group — **`0` `/management/**` routes and `0` `/operations/**` routes**).  
**Complete Machine-Readable Route Plans (100% Linked to Legacy `PG-001`–`PG-260`):**
- Management Portal (`176` legacy pages mapped): [`MANAGEMENT-PORTAL-ROUTE-PLAN.csv`](./MANAGEMENT-PORTAL-ROUTE-PLAN.csv)
- Operations Portal (`56` legacy pages mapped): [`OPERATIONS-PORTAL-ROUTE-PLAN.csv`](./OPERATIONS-PORTAL-ROUTE-PLAN.csv)

## 1. App Router Refactor Structure (`AD-01` Option A — Preserve & Refactor)
Refactor `app/(dashboard)/` into two dedicated permission-gated Next.js App Router route groups sharing `services/*`, `components/shell/*`, and PostgreSQL RLS:
- **`app/(auth)/`:** `/login`, `/forgot-password`, `/reset-password`, `/auth/mfa-setup`, `/auth/mfa-verify`, `/auth/callback`.
- **`app/(management)/management/**`:** Dedicated `layout.tsx` enforcing `await requirePermission("access.portal.management")` (plus `AAL2` check for privileged roles per `AD-03`). Deep forest-green portal header (`#164630`) + `"MANAGEMENT PORTAL"` badge.
- **`app/(operations)/operations/**`:** Dedicated `layout.tsx` enforcing `await requirePermission("access.portal.operations")`. Slate-emerald portal header (`#1a583a`) + `"OPERATIONS PORTAL"` badge.
- **Post-Login Smart Redirect (`app/page.tsx` & legacy `/dashboard` redirect):** Users holding ONLY `access.portal.operations` land directly on `/operations`; users holding `access.portal.management` land on `/management` (with an optional Portal Switcher in the top bar ONLY if they also hold `access.portal.operations`). Temporary compatibility redirects from old `/dashboard/*` paths may preserve bookmarks during Wave 1D refactoring and be removed prior to Phase 15.

## 2. Proposed Portal Navigation Structures (Every Item Linked to Legacy Traceability)

### Management Portal (`/management/**` — 12 Groups)
1. **Executive Dashboard:** `/management` (`PG-003 Management/index.php` — live KPIs, Valuation, Cash; gated on `Q-03`–`Q-08` for final financial formulas)
2. **Approvals Hub:** `/management/approvals` (cross-portal Pending Production Logs, Raw Stock Receipts, Expenses, Export POs, Bank Instructions — replaces `1,010 B` stub!)
3. **Finance:** `/management/finance/payables`, `/management/finance/payments`, `/management/expenses`, `/management/expenses/imprest`, `/management/investments`, `/management/assets` (`PG-004..PG-184` finance pages)
4. **Banking & Treasury:** `/management/banking`, `/management/banking/balances`, `/management/banking/instructions`, `/management/finance/exchange-rates`, `/management/finance/liquidity`
5. **Procurement Oversight:** `/management/suppliers`, `/management/suppliers/advances`, `/management/inventory/approvals` (plus preserved `Pluck-Agro-ERP` Supplier Quotations/Requisitions sub-views)
6. **Inventory Oversight:** `/management/products`, `/management/inventory`, `/management/inventory/valuation`, `/management/inventory/transfers`
7. **Production Oversight:** `/management/production/daily-logs`, `/management/production/approvals`, `/management/production/reports` (+ Quality Oversight from preserved `REPO-P5`)
8. **Sales & Export:** `/management/customers`, `/management/purchase-orders` *(Customer Export Sales Contracts)*, `/management/sales`, `/management/export`, `/management/costing`
9. **Logistics Oversight:** `/management/dispatch`, `/management/dispatch/reports`
10. **Employees & Administration:** `/management/employees`, `/management/settings/roles`, `/management/governance/*`, `/management/recommendations`
11. **Reports:** `/management/reports/*` (Weekly, Annual [`Q-12`], Liquidity, Stock Intelligence, Market Forecast)
12. **System Settings:** `/management/settings/audit-logs`, `/management/settings/profile`, `/management/settings`

### Operations Portal (`/operations/**` — 10 Groups)
1. **Operational Dashboard:** `/operations` (`PG-185 Operation/index.php`)
2. **Production:** `/operations/production/daily-logs`, `/operations/production/reports` (+ preserved Quality Lab/Inspections/Holds from `REPO-P5`)
3. **Gum Arabic Grading & Cleaning:** `/operations/production/daily-logs/new` (dedicated 9-grade Cleaning Sheet — gated on `Q-03`/`Q-04`)
4. **Raw Materials:** `/operations/inventory/receiving/new`, `/operations/suppliers` *(read-only)*
5. **Warehouse & Inventory:** `/operations/inventory`, `/operations/inventory/reconciliation` *(gated `Q-11`)*, `/operations/inventory/transfers` *(gated `Q-07`)*, `/operations/inventory/waste-sales` *(gated `Q-06`)*
6. **Procurement Execution:** `/operations/purchase-orders` *(approved Export PO schedule for floor planning)* + operational Goods Receipts
7. **Dispatch:** `/operations/dispatch`, `/operations/dispatch/new`
8. **Waybills:** `/operations/dispatch/[id]/waybill` → `/api/documents/operations/waybill`
9. **Logistics:** `/operations/logistics/expenses`, `/operations/dispatch/reports`
10. **Operational Reports & Expenses:** `/operations/expenses`, `/operations/expenses/imprest`, `/operations/recommendations`, `/operations/reports/*`, `/operations/settings/profile`

## 3. Shared Interface Shell Specification
- **Components Refactored From `components/layout/`:** `AppShell`, `PortalSidebar` (permission-filtered server-side — hiding links is UX only, never authorization!), `PortalHeader` (Portal Switcher, dynamic `Breadcrumbs`, live `CommandSearch` `Cmd/Ctrl+K`, live `NotificationPopover` wired to `public.notifications`, `ThemeToggle`, `UserMenu`), `MobileNav` (slide-over drawer + 44px tap targets), `PageSkeleton` (`loading.tsx`), `EmptyState`, and `ErrorState` (`error.tsx`).
- **Stub Route Honesty Rule:** Any Phase 09–11 route not yet implemented during Wave 1D MUST explicitly render a clear `"Wave 2 Module — Pending Business-Rule Sign-Off"` banner naming the exact blocking `Q-XX` IDs — NEVER claiming `"Ready"` or presenting fake metrics.
