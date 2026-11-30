# PLUCK ERP 2.0 — STAGE A MASTER REMEDIATION REPORT

**Audit Date:** 2026-11-29 (Africa/Lagos)  
**Execution Stage:** Stage A — Complete Independent Acquisition, Verification & Remediation Plan (Read-Only)  
**Compliance Posture:** Zero application code, database schema, migration, Supabase, Vercel, or Git changes performed. Production untouched.

---

## 1. Executive Summary & Independent Baseline Verification
An independent forensic audit was conducted across all three project artifacts:
- **Legacy Reference System:** `https://github.com/baiitax/pluck_erp` (`cb0e0db`, dated `2026-09-01`) — **STILL PUBLICLY CLONEABLE (`P0` OPEN)**.
- **Existing ERP 2.0 Implementation:** `https://github.com/baiitax/Pluck-Agro-ERP` (`68302a6`, dated `2026-11-18`) — **STILL PUBLICLY CLONEABLE (`P0` OPEN)**.
- **Workspace Documentation:** `/home/user/docs/` (`phase-00/`: `29` files, `phase-01/`: `67` files, `project-review/`: `21` files — `117` pre-existing files; `/home/user` itself has no Git repo or app source code).

### Recalculated Legacy Baseline (Verified Directly From Source Repo & SQL Dump)
- **Legacy Pages:** **`260`** (`249` PHP + `11` HTML; `0` missing; `0` untracked non-library files; total repo files incl. third-party FPDF/QR/Mailer libs = `321` PHP + `15` HTML).
- **Legacy Features:** **`239`** (`FT-001`–`FT-239`) normalized to Section 3.1 taxonomy:
  - `PRESERVE_AND_MODERNIZE`: **152**
  - `REPLACE_WITH_APPROVED_EQUIVALENT` *(55 authenticated PDFs)*: **55**
  - `REPAIR_WITH_APPROVAL` *(24 disputed-rule + 8 broken/empty `Q-11`)*: **32**
- **Legacy Page Dispositions (`260` rows in `02-traceability/LEGACY-TO-NEW-PAGE-MAP.csv`):** `PRESERVE_AND_MODERNIZE` = **185**, `REPLACE_WITH_APPROVED_EQUIVALENT` = **54**, `RETIRE_WITH_APPROVAL` = **15**, `REPAIR_WITH_APPROVAL` = **6**.
- **Legacy MySQL Database (`sql/pluckag1_erp_system.sql`, `558,992` bytes):** **`36`** tables, **`357`** columns, **`36`** `ALTER PKs`, **`0`** Foreign Keys, **`3,077`** exact data rows (`29` populated + `7` empty tables), plus **`8`** PHP-referenced tables absent from the dump (`44` total rows in `MIGRATION-TRACEABILITY.csv`). Verified anomalies: **`16 / 70`** orphan `payment_records`, **`5 / 5`** corrupted `bank_instructions_logs` (`source_bank_id = 0`), **`5 / 6`** short/plaintext passwords in `employee_table`, exact `dispatch_sheet` row count = **`24`**.

---

## 2. Clear Eight-Point Audit Classification (Section 15 Mandate)

### 2.1 What Is Genuinely Complete
1. **Phase 00 Technical Discovery (`/home/user/docs/phase-00/`, `29` files):** All recalculated legacy page (`260`), feature (`239`), table (`36`), column (`357`), row (`3,077`), orphan (`16`), and security (`SEC-001`–`SEC-020`) metrics verified 100% accurate against the real repo. *(Status: `READY_FOR_REVIEW` — not `ACCEPTED` until `Q-01`–`Q-15` close.)*
2. **Project Review Snapshot (`/home/user/docs/project-review/`, `21` files):** Accurate forensic audit of `Pluck-Agro-ERP @ 68302a6` (`22` defects, `10` risks, `239`-feature parity table).
3. **Reusable Engineering Core Inside `Pluck-Agro-ERP @ 68302a6`:** Strict TypeScript + Zod schemas, BigInt fixed-point decimal engine (`lib/uom/decimal.ts`), PGlite DB test harness (`tests/helpers/pglite.ts`), `audit_logs` immutable table, Governance/SoD/Delegation infrastructure, and generic Master Data CRUD.
4. **Stage A Remediation Baseline (`/home/user/docs/remediation/`, `24` files):** Complete acquisition, decision, defect, traceability, and roadmap package produced now.

### 2.2 What Is Only Documented But NOT Implemented
- **Dual-Portal Architecture:** Management Portal (`/management/**` — `176` mapped routes) and Operations Portal (`/operations/**` — `56` mapped routes) exist **only in Phase 01 documentation** (`0` routes implemented in `Pluck-Agro-ERP`).
- **Pluck Agro Core Business Modules (`158 / 239` legacy features = `66.1%` Not Implemented):** Daily 9-grade Gum Arabic Cleaning Log, Stone Gum yield & IAS 2 Valuation, 5.5x Enterprise Valuation, Export Purchase Orders (Customer Sales Contracts + ATP), Outbound Dispatch & Waybills, Logistics Expenses, Export Containers & 22 MT Cost/ROI Calculator, Banking & Bank Instructions, FX 3-Tier Liquidity, General Expenses & Imprest, Payables/Payments/Investor Capital, Fixed Assets, Investments, Recommendations/Tickets, Financial/Annual Reports, **55 Authenticated PDF Generators**, and **4 Private Supabase Storage Buckets**.
- **11 Stub/Placeholder Pages in `Pluck-Agro-ERP` (`~1.0–1.1 KB` each):** `approvals`, `assets`, `dispatch`, `documents`, `expenses`, `export`, `finance`, `notifications`, `reports`, `sales`, `treasury`.

### 2.3 What Is Incomplete
- **Phase 01 Blueprint (`67` files — `NEEDS_REMEDIATION`):** Technically strong, but caught 4 concrete gaps: `DEF-023` (unreconciled split with `Pluck-Agro-ERP` + phase numbering collision), `DEF-024` (non-standard disposition strings in `requirements-traceability.csv`), `DEF-025` (`DISC-06`–`09` bundled as a range instead of itemized individually), and `DEF-026` (`11 HTML + 1 PHP` wording drift in `route-inventory.md`).
- **Existing `Pluck-Agro-ERP` Partial Parity (`66 / 239` = `27.6%`):** Generic Suppliers/Customers/Products/Inventory/Production exist but lack Pluck Agro's dual portals, legacy fields, 9-grade outputs, waste sales, and valuation formulas.
- **Automated Testing (`DEF-008`):** Zero authenticated Playwright E2E tests; missing Phase 4/5 RLS negative-access tests; `0 / 26` Pluck Agro end-to-end workflows tested across dual portals.

### 2.4 What Is Incorrect and Needs Repair
- **P0 Credential Exposure (`Q-01` / `DEF-001`):** Both `baiitax/pluck_erp` and `baiitax/Pluck-Agro-ERP` remain publicly cloneable with exposed SQL dump / live account details.
- **P0 Live Outage & Schema Drift (`DEF-002`):** Live `/api/health` returned HTTP 503 (paused free-tier DB); Phase 5 code pushed ahead of migrations `0074`–`0083`.
- **P0/P1 RLS & Auth Security Defects (`DEF-003`, `DEF-004`, `DEF-005`, `DEF-010`, `DEF-011`, `DEF-012`, `DEF-018`):** `0` migrations check `auth.jwt()` for `sessions_valid_after` (revoked JWTs bypass RLS); terminated employees pass RLS; `5 / 7` RBAC scopes unenforced in RLS; dev Supabase auth insecure; Phase 0/1 read services lack internal `requirePermission()`; in-memory rate limiter + missing CSP/HSTS.
- **P1/P2 Architectural & UX Drift (`DEF-006`, `DEF-007`, `DEF-009`, `DEF-014`, `DEF-015`, `DEF-016`, `DEF-017`, `DEF-022`):** Single `/dashboard` instead of dual portals; `lucide-react` used instead of approved `react-icons`; Dark mode missing; header search disabled; notifications table disconnected; dashboard shows `"Planned"` during DB outage; `0` Storage buckets; `purchase_orders` models supplier POs instead of Pluck Agro's Export Customer Sales Contracts.

### 2.5 What Is Blocked by Stakeholder Decisions
- **P0 Security Containment (`Q-01` / `DEF-001`):** Blocks all staging/production cloud work.
- **Codebase Baseline (`AD-01` / `DEF-023`):** Blocks starting Phase 02–11 code edits until "Preserve & Refactor `Pluck-Agro-ERP`" vs. "Greenfield Rebuild" is formally approved.
- **Disputed Calculations (`Q-03`–`Q-08`, `Q-13`, `DISC-01`–`DISC-10` — `12` of `24` business rules):** Blocks locking final SQL stock/valuation/Balance-Sheet views & production/approval RPCs.
- **Migration Data Triage (`Q-02`, `Q-09`, `Q-10`, `Q-11`):** Blocks Phase 12 production data migration (`16` orphan `payment_records`, `5/5` zeroed `bank_instructions_logs`, 3-month stale dump, `15` dead templates/stubs).
- **Governance & Platform Policies (`Q-12`, `Q-14`, `Q-15`, `AD-02`, `AD-03`, `AD-04`):** Blocks 9-role production seeding, Pro Tier provisioning, MFA policy lock, PDF letterhead finalization, and annual report consolidation.

### 2.6 What Can Safely Proceed Immediately (Once `AD-01` + Stage C Authorization Are Granted)
1. **Stage C (Phase 01 Minor Doc Remediation):** Repair `DEF-024`, `DEF-025`, `DEF-026` in `docs/phase-01/`.
2. **Phase 03 Technical Security Hardening (Local Env):** Fix `DEF-003` (`auth.jwt()` `iat >= sessions_valid_after`), `DEF-004` (`employment_status`), `DEF-010` (RBAC scopes), `DEF-011` (CSP/HSTS), `DEF-012` (distributed rate limit), `DEF-018` (`requirePermission()` on all reads) + full PGlite RLS tests.
3. **Phase 04 Dual-Portal Foundation & Design System (Local Env):** Refactor single `/dashboard` into `/management/**` and `/operations/**`, swap `lucide-react` → `react-icons`, implement Light/Dark mode, live global search, live notifications, and honest DB-error UI (`DEF-006`, `DEF-014`–`DEF-016`).
4. **Phase 02 Non-Disputed Schema Foundations (Local Env):** Add 4 private Supabase Storage buckets (`DEF-009`), Dispatch/Waybills, Logistics, Export Containers, Banking, and Tickets schemas.

### 2.7 What Requires Explicit Approval
All 29 items in `docs/remediation/MASTER-DECISION-REGISTER.md` (`Q-01`–`Q-15`, `DISC-01`–`DISC-10`, `AD-01`–`AD-04`), packaged cleanly as an actionable checklist in `docs/remediation/01-decisions/STAKEHOLDER-APPROVAL-REQUEST.md`.

### 2.8 Recommended Next Execution Phase
1. **Immediate Action (Owner):** Execute **`Q-01`** (privatize repos + rotate exposed credentials) and sign off **`AD-01`** (**Recommended: Preserve & Refactor `Pluck-Agro-ERP`**) plus **`Q-03`–`Q-15` / `AD-02`–`AD-04`**.
2. **Immediate Next Engineering Step Upon Your Explicit Authorization:** **Stage C (Phase 01 Doc Remediation) → Phase 02 & Phase 03 (Physical Schema Extensions + P0/P1 Auth/RLS Security Hardening in Isolated Local Environment)**, followed sequentially by **Phase 04 (Dual-Portal Shell & `react-icons` Design System)** through **Phase 15**.

---

## 3. Complete Index of Stage A Deliverables Created (`/home/user/docs/remediation/`)
- **Root Master Reports (5):** `MASTER-REMEDIATION-REPORT.md`, `MASTER-PHASE-REGISTER.md`, `MASTER-DECISION-REGISTER.md`, `MASTER-DEFECT-REGISTER.md`, `MASTER-REMEDIATION-ROADMAP.md`
- **00 — Project Acquisition (7):** `PROJECT-ACQUISITION-REPORT.md`, `REPOSITORY-STATE.md`, `DOCUMENTATION-INVENTORY.md`, `PHASE-DELIVERABLE-INVENTORY.md`, `EXISTING-IMPLEMENTATION-INVENTORY.md`, `DEPENDENCY-AND-BLOCKER-REGISTER.md`, `REMEDIATION-PLAN.md`
- **01 — Decisions & Blockers (6):** `MASTER-DECISION-REGISTER.md`, `P0-P1-BLOCKER-REGISTER.md`, `BUSINESS-RULE-RECONCILIATION.md`, `ARCHITECTURE-DECISION-REVIEW.md`, `STAKEHOLDER-APPROVAL-REQUEST.md`, `DEFERRED-DECISIONS.md`
- **02 — Master Traceability Registers (6 CSVs):** `LEGACY-TO-NEW-PAGE-MAP.csv` (`260` rows), `FEATURE-IMPLEMENTATION-REGISTER.csv` (`239` rows), `BUSINESS-RULE-TRACEABILITY.csv` (`24` rows), `WORKFLOW-TEST-TRACEABILITY.csv` (`26` rows), `PERMISSION-TRACEABILITY.csv` (`60` rows), `MIGRATION-TRACEABILITY.csv` (`44` rows)
