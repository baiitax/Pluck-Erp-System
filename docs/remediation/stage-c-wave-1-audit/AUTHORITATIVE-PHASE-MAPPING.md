# Authoritative Project Phase Taxonomy & Numbering Reconciliation (`DEF-023`)

**Defect Addressed:** `DEF-023` (`P1` — Numbering collision between `Pluck-Agro-ERP` internal Phases 0–5 and Project Charter Phases 00–15).  
**Rule:** Zero existing files renamed or moved during Stage C. All historical references in `Pluck-Agro-ERP/docs/phase-*-report.md` and `/home/user/docs/phase-00|01/` are preserved via explicit cross-reference IDs.

## 1. Proposed Canonical Numbering Convention
Adopt **Two-Digit Charter Phase IDs (`Phase 00`–`Phase 15`)** as the **single authoritative program taxonomy**, while tagging pre-existing `Pluck-Agro-ERP` deliverables with immutable historical origin codes **`REPO-P0` through `REPO-P5`** (and `REPO-P6` scope record) and grouping active remediation execution into **Delivery Waves (`Wave 1A–1D`, `Wave 2`, `Wave 3`)**.

## 2. Complete Three-Way Reconciliation Matrix

| Authoritative Phase ID | Canonical Phase Name | Colliding `Pluck-Agro-ERP` Historical Ref | Remediation Wave | Conflict / Duplication Identified | Current Status |
|---|---|---|---|---|---|
| **`Phase 00`** | Legacy Acquisition & Baseline Audit | *(None — `REPO-P0` was "App Foundation"!)* | Pre-Wave *(Verified)* | **COLLISION:** `Pluck-Agro-ERP/docs/phase-0-acceptance.md` called App Foundation "Phase 0", whereas Charter Phase 00 is Legacy PHP/MySQL Audit! | `READY_FOR_REVIEW` |
| **`Phase 01`** | Business Process Definition & System Architecture | *(None — `REPO-P1` was "Governance & Access"!)* | **Wave 1A** *(Doc Fixes)* | **COLLISION:** `REPO-P1` (`phase-1-governance.md`) implemented Auth/RBAC/Governance, whereas Charter Phase 01 is Architecture Blueprint! | `NEEDS_REMEDIATION` |
| **`Phase 02`** | Physical Database Architecture & Foundation | `REPO-P0..P5` migrations `0001`–`0083` (`137` tables) | **Wave 1C** (Non-Disputed) + **Wave 2** (Disputed) | `REPO-P2` was "Master Data"; DB migrations were spread across `REPO-P0..P5` with `0` Storage buckets & missing Pluck Agro tables. | `NEEDS_REMEDIATION` |
| **`Phase 03`** | Authentication, Authorization & Security | `REPO-P0` (Auth) + `REPO-P1` (RBAC/Governance) | **Wave 1B** | `REPO-P1` left `DEF-003`, `DEF-004`, `DEF-005`, `DEF-010`, `DEF-018` open and lacked `auth.portal.*` & privileged MFA (`AD-03`). | `NEEDS_REMEDIATION` |
| **`Phase 04`** | Shared App Foundation & Design System | `REPO-P0` (`app/(dashboard)/` single shell) | **Wave 1D** | Built single `/dashboard` with `lucide-react` and no Dark mode (`DEF-006`, `DEF-014`–`016`). | `NEEDS_REMEDIATION` |
| **`Phase 05`** | Core Master Data & Administration | `REPO-P1` (Admin) + `REPO-P2` (`master-data`) | **Wave 2** | Reusable CRUD exists, needs dual-portal relocation + legacy Pluck Agro fields (`staff_id`, bank accounts, product grades, expense cats). | `NEEDS_REMEDIATION` |
| **`Phase 06`** | Procurement & Raw Material Management | `REPO-P3` (`procurement`, `0042`–`0057`) | **Wave 2** *(Gated `Q-05`, `Q-08`)* | Built supplier POs; must add Pluck Agro raw intake (`stock_sheet`), `credit_sheet` parity, GRN PDF, and `Q-05` approval gate. | `NEEDS_REMEDIATION` |
| **`Phase 07`** | Inventory & Warehouse Management | `REPO-P4` (`inventory`, `0058`–`0066`) | **Wave 2** *(Gated `Q-03`–`07`, `Q-11`)* | Generic lots/counts/transfers built; missing Raw/Clean/Waste buckets, Stone Gum yield, Waste Sales, IAS 2 valuation. | `NEEDS_REMEDIATION` |
| **`Phase 08`** | Production Management | `REPO-P4` (`production`, `0067`–`0073`) | **Wave 2** *(Gated `Q-03`, `Q-04`)* | Generic batches built; missing **Daily 9-Grade Gum Arabic Cleaning Log** & cross-portal Management approval. | `NEEDS_REMEDIATION` |
| **`Phase 08Q`** *(Extension)* | Quality Management *(Net-New Value Preserved)* | `REPO-P5` (`quality`, `0074`–`0083`, `20` pages) | **Wave 1B** (RLS tests) + **Wave 1D** (Portal placement) | **Preserved net-new capability** not in legacy PHP; requires Phase 5 RLS tests (`DEF-008`) & placement inside Operations/Management Quality menus. | `NEEDS_REMEDIATION` |
| **`Phase 09`** | Sales, Dispatch & Logistics | Stubs (`dispatch`, `sales`, `export`) | **Wave 1C** (Base DDL) + **Wave 2** | 100% unbuilt: Customer Export Sales POs (USD + ATP), Dispatch & Waybills, Logistics Expenses, Export Containers & 22 MT ROI. | `NOT_STARTED` |
| **`Phase 10`** | Finance & Accounting | Stubs (`finance`, `treasury`, `expenses`, `assets`) | **Wave 1C** (Base Bank) + **Wave 2** | 100% unbuilt: Banking, FX Liquidity, Bank Instructions, Expenses & Imprest, Payables/Payments/Investors, Fixed Assets, Investments. | `NOT_STARTED` |
| **`Phase 11`** | Reporting & Document Management | Stubs (`reports`, `documents`) | **Wave 2** *(Gated `Q-12`, `Q-15`)* | 100% unbuilt: 18 unified reports + 55 authenticated PDFs + 4 Storage buckets UI. | `NOT_STARTED` |
| **`Phase 12`** | Legacy Data Migration | None (`0` rows migrated) | **Wave 3** *(Gated `Q-02`, `Q-09`–`11`)* | Blocked on fresh live MySQL dump + orphan/corrupted row decisions. | `BLOCKED` |
| **`Phase 13`** | Integration & End-to-End Workflows | None (cross-portal E2E absent) | **Wave 3** | Blocked on Phases 02–11 completion. | `NOT_STARTED` |
| **`Phase 14`** | Comprehensive Quality Assurance | Unit (`179`) + PGlite (`151`), `0` auth E2E | **Wave 1B** + **Wave 3** | Must add authenticated Playwright E2E, full RLS tests, WCAG 2.1 AA, performance & security testing. | `NEEDS_REMEDIATION` |
| **`Phase 15`** | Release Readiness & Production Prep | Broken live deploy (`DEF-002`) | **Wave 3** *(Gated `Q-01`, `AD-02`)* | Blocked on `Q-01`, Supabase Pro Tier, Vercel access, QA pass, and separate deployment authorization. | `BLOCKED` |

## 3. Documentation Reference Migration Protocol (For Wave 1A Execution)
1. **Never delete or rename** `Pluck-Agro-ERP/docs/phase-{0..5}-*.md` — add a top-of-file banner cross-referencing the canonical `Phase XX` & `REPO-PX` ID.
2. Update `Pluck-Agro-ERP/README.md` (`DEF-017`) to point to the authoritative `Phase 00`–`Phase 15` taxonomy.
3. All future migrations (`0084+`), PR titles, and Phase Completion Reports MUST cite canonical `Phase XX` + `Wave X` IDs only.
