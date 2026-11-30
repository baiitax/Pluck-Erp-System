# Existing Implementation Inventory (`baiitax/Pluck-Agro-ERP @ 68302a6`)

## 1. Quantitative Codebase Snapshot (Independently Verified)
| Asset Class | Count | Exact Details |
|---|---:|---|
| Next.js `app/**/page.tsx` routes | **135** | `1` root + `3` `(auth)` + `131` `(dashboard)` (`0` `/management`, `0` `/operations`) |
| Pure Stub / Placeholder Pages (`~1.0–1.1 KB`) | **11** | `approvals`, `assets`, `dispatch`, `documents`, `expenses`, `export`, `finance`, `notifications`, `reports`, `sales`, `treasury` |
| API Route Handlers (`route.ts`) | **3** | `/api/audit-logs/export`, `/api/health`, `/auth/callback` (`0` PDF endpoints) |
| Server Action Modules | **12** | `app/(auth)/actions.ts` + 11 domain `actions.ts` under `app/(dashboard)/` |
| Domain Service Files (`services/`) | **65** | Auth, Accounts, Audit, Authorization, Departments, Employees, Governance, Inventory, Master Data, Permissions, Positions, Procurement, Production, Quality, Roles, System, Users |
| Utility / Validation Modules (`lib/`) | **38** | Zod schemas, BigInt decimal math (`lib/uom/decimal.ts`), Supabase clients, rate limiter, governance helpers |
| Supabase SQL Migrations (`supabase/migrations/`) | **83** | `0001_create_departments.sql` .. `0083_seed_quality_grants.sql` |
| PostgreSQL Tables Created | **137** | Strong relational DDL for Governance, Master Data, Generic Procurement, Generic Inventory/Production, Quality |
| Supabase Storage Buckets in Migrations | **0** | **ZERO** (`DEF-009`) |
| RLS Migrations Checking `auth.jwt()` / `sessions_valid_after` | **0** | `sessions_valid_after` exists (`0029`) but is **UNENFORCED in RLS** (`DEF-003`); `employment_status` **UNENFORCED in RLS** (`DEF-004`) |
| Automated Test Files | **28** | `13` Vitest unit + `7` PGlite DB/RLS + `6` Playwright E2E (unauthenticated redirect checks only, `DEF-008`) + `1` live script + `1` helper |
| Icon Library Installed | `lucide-react` | **MISMATCH (`DEF-016`):** Charter mandates **`react-icons`** (`react-icons` NOT installed) |

## 2. What Is Genuinely Reusable vs. Deficient / Missing
- **Genuinely Solid Reusable Assets (Preserve & Refactor if `AD-01 = Refactor`):** Strict TypeScript + Zod validation architecture, BigInt decimal engine (`lib/uom/decimal.ts`), PGlite local DB test harness (`tests/helpers/pglite.ts`), Governance/SoD/Delegation framework, Master Data CRUD patterns, immutable `audit_logs` table, and clean `services/` layer separation.
- **Fundamentally Incorrect / Missing Relative to Pluck Agro Legacy & Charter:**
  1. **Single `/dashboard` shell** instead of mandated dual **Management Portal (`/management/**`)** and **Operations Portal (`/operations/**`)** (`DEF-006`).
  2. **Procurement `purchase_orders` models Supplier POs ONLY**, whereas Pluck Agro's legacy `purchase_order` is **Customer Export Sales Contracts with USD pricing & ATP checks** (`WF-05`/`WF-13`).
  3. **Production models generic batches**, missing Pluck Agro's **Daily 9-Grade Gum Arabic Cleaning Log** (`clean`, `red_gum`, `danger`, `stone_gum`, `tsaki`, `dust`, `grade_3`, `powder`, `grade_2_special`, `unseen`) and **Stone Gum yield / IAS 2 Valuation / 5.5x EV** (`DEF-007`).
  4. **Zero implementation** of Sales/Export POs, Dispatch & Waybills, Logistics, Export Containers, Cost Calculator, Banking & Bank Instructions, FX Liquidity, Expenses & Imprest, Payables/Payments/Investors, Fixed Assets, Investments, Recommendations/Tickets, Financial Reports, 55 Authenticated PDFs, or Storage Buckets (**`158/239` = 66.1% Not Implemented; `66/239` = 27.6% Partial; `15/239` = 6.3% Implemented**).
  5. **P0/P1 Security Defects:** `DEF-001` (public creds), `DEF-002` (live HTTP 503 + migration drift), `DEF-003` (RLS revocation bypass), `DEF-004` (terminated employee RLS bypass), `DEF-005` (dev auth config), `DEF-010` (5/7 unenforced RBAC scopes).
