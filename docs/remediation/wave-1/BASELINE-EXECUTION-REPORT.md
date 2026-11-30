# Wave 1 Preflight — Baseline Execution Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Target Repository:** `https://github.com/baiitax/Pluck-Agro-ERP.git` (cloned to local isolated `/home/user/pluck-agro-erp`)  
**Starting Commit:** `68302a64725b464b8ecd93f40f6e6ff6fc073ed1` (`2026-11-18 01:15:24 +0000` — `feat(quality): Phase 5 — quality management, lab inspection, NCR/CAPA, certificates and quality release`)  
**Isolated Local Branch:** `remediation/wave-1` *(created cleanly from `main`; `0` commits, `0` pushes)*  
**Pre-Existing Uncommitted User Changes:** `NONE` (`git status -s` clean prior to Wave 1).  
**Hosted Environment Isolation Check:** Confirmed `0` Supabase/Vercel/Postgres cloud environment variables set (`NODE_OPTIONS`, `E2B_SANDBOX_ID`, `E2B_SANDBOX` only). Local database testing runs exclusively inside disposable in-process PGlite WASM (`@electric-sql/pglite`).

## 1. Local Toolchain Inventory
| Tool | Status | Exact Version / Notes |
|---|---|---|
| `git` | Available | `git version 2.47.3` |
| `node` | Available | `v20.20.2` |
| `npm` / `npx` | Available | `10.8.2` (`npm ci` installed 475 packages cleanly in 16s) |
| `vitest` / `@electric-sql/pglite` | Available | `v4.1.12` (real PostgreSQL WASM for all SQL migrations, triggers, RPCs & RLS) |
| `docker` / `supabase` CLI / `psql` | **UNAVAILABLE IN SANDBOX** | **Infrastructure Boundary Recorded:** Cannot run Dockerized local Supabase (`supabase start` / live GoTrue / live Storage HTTP API) inside this container. Any acceptance check requiring live GoTrue or live Storage HTTP API will be explicitly marked **`BLOCKED (LOCAL_DOCKER_UNAVAILABLE)`** rather than faked with mocks (per Sections 6.8, 7.2 & 13). |
| `playwright` / `chromium` | npm pkg present; system `chromium` absent | Will verify if browser binary is available during Wave 1D; otherwise HTTP-level Next.js SSR/API tests run locally and browser-only tests are honestly reported. |

## 2. Exact Baseline Command Output (Before Any Wave 1 Edits)
| Command | Result | Exact Metrics / Known Pre-Existing Issues |
|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors |
| `npm run lint` (`eslint .`) | **PASS (1 warning)** | `0` errors, **`1` pre-existing warning (`DEF-019`)**: `components/tables/data-table.tsx:47:17` (`react-hooks/incompatible-library` on `useReactTable()`) |
| `npm run test:unit` | **PASS** | **13 files / 179 passed (0 failed)** in `2.91s` |
| `npm run test:database` (PGlite) | **PASS** | **7 files / 151 passed (0 failed)** across `83` migrations (`0001`–`0083`) in `29.29s` |
| `npm run build` (`next build`) | **PASS** | Next.js `16.4.6` (Turbopack) compiled `135` page routes + `3` API routes in `13.7s` |

## 3. Existing Codebase Inventory Confirmed
- **Routes:** `135` `page.tsx` (`0` `/management/**`, `0` `/operations/**`, `11` ~1 KB stubs) + `3` `route.ts` (`/api/health`, `/api/audit-logs/export`, `/auth/callback`).
- **Migrations:** `83` (`0001_create_departments.sql` .. `0083_seed_quality_grants.sql`), `137` tables, `314` RLS policies, `137` `SECURITY DEFINER` functions, `0` Storage buckets.
- **Icons:** `126` files importing `lucide-react`; `react-icons` absent.
