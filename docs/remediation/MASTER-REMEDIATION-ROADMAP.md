# Master Remediation & Delivery Roadmap (Stage A → Stage F)

## Gate 0 — Stakeholder Authorization & P0 Containment (BLOCKING GATE — NOW)
- **Owner Actions:** Close **`Q-01`** (privatize `pluck_erp` & `Pluck-Agro-ERP`, rotate all exposed credentials), sign off **`AD-01`** (Recommended: Preserve & Refactor `Pluck-Agro-ERP`), and sign off **`Q-02`–`Q-15` / `AD-02`–`AD-04`** (or formally defer non-blocking items).
- **Exit Gate:** Written authorization to begin Stage C/D in an isolated local development workspace.

## Stage C — Phase 00 & Phase 01 Remediation (1 Short Sprint — Unlocked Immediately Upon Authorization)
1. Apply minor Phase 01 doc alignment fixes (`DEF-024`, `DEF-025`, `DEF-026`) and embed the official Phase 00–15 mapping (`DEF-023`).
2. Clone `Pluck-Agro-ERP` into an isolated local remediation workspace (no pushes, no production touches) if `AD-01 = Option A`.
3. **Exit Gate:** Phase 00 & Phase 01 formally ready for `COMPLETE` / `ACCEPTED`.

## Stage D — Dependency-Ordered Implementation (Local Isolated Environment Only)

### Wave 1 — Security, Dual-Portal Shell & Non-Disputed Schema Foundation (Can Proceed Even While `Q-03`–`Q-10` Finalize)
1. **Phase 03 (Auth, RBAC & RLS Remediation):** Fix `DEF-003` (`auth.jwt()` `iat >= sessions_valid_after`), `DEF-004` (`employment_status`), `DEF-010` (all 7 RBAC scopes), `DEF-011` (CSP/HSTS), `DEF-012` (distributed rate limit), `DEF-018` (`requirePermission()` on all read/write services), add `auth.portal.management` & `auth.portal.operations` gates, and pass 100% PGlite negative-access RLS tests.
2. **Phase 04 (Dual-Portal Shell & Design System):** Split single `/dashboard` into `/management/**` (`app/(management)/`) and `/operations/**` (`app/(operations)/`) with authorized Portal Switcher (`DEF-006`); replace `lucide-react` with approved **`react-icons`**; implement Light/Dark themes, live header search, live notifications (`DEF-014`), honest DB-error UI (`DEF-015`), and clean responsive tables/forms (`DEF-016`, `DEF-019`, `DEF-022`).
3. **Phase 02A (Non-Disputed Schema Foundations):** Add 4 private Supabase Storage buckets + RLS (`DEF-009`) and non-disputed core Pluck Agro tables (Export POs, Dispatches/Waybills, Logistics Expenses, Export Containers, Banking/FX/Bank Instructions, Expenses/Imprest, Payables/Payments, Fixed Assets, Investments, Recommendations/Tickets).

### Wave 2 — Business-Rule-Locked Domain Modules (Gated on `Q-03`–`Q-08`, `Q-13`, `AD-04`)
4. **Phase 02B (Canonical Views & Atomic RPCs):** Lock Stone Gum/Tsaki yield, Pending log stock rules, Waste ledger/pricing, Transfer ledger unification, Balance Sheet views, and all 8 pessimistic-locked atomic PL/pgSQL RPCs.
5. **Phase 05–08 (Master Data, Procurement/Raw Intake, Inventory/Valuation, 9-Grade Production):** Align existing Master Data/Procurement/Inventory/Production services to Pluck Agro's authentic dual-portal workflows (`WF-01`–`WF-12`) + preserve Quality Management module.
6. **Phase 09–10 (Sales/Export PO/Dispatch/Logistics & Finance/Banking/Expenses/Assets):** Replace all `11` stub pages with full vertical slices (`WF-13`–`WF-24`) backed by atomic RPCs, SoD approvals, and audit trails.
7. **Phase 11 (Reporting & 55 Authenticated PDFs + Storage Vault):** Build all 18 unified SQL-view reports (`RPT-01`–`RPT-18`, consolidating `RPT-04` per `Q-12`), CSV formula-safe exports, private Storage uploads/signed downloads, and authenticated `/api/documents/{portal}/{docType}` PDF generators (`Q-15`).

### Wave 3 — Controlled Migration, Cross-Portal QA & Release Readiness (Gated on `Q-02`, `Q-09`, `Q-10`, `Q-11`, `AD-02`)
8. **Phase 12 (Legacy Data Migration):** Build MySQL→PostgreSQL staging ETL preserving `legacy_id`, run dry runs with explicit exception register (zero silent drops of the `16` orphan `payment_records` or `5` zeroed `bank_instructions_logs`), and verify full financial/tonnage reconciliation.
9. **Phase 13–14 (Cross-Portal E2E & Full QA Suite):** Execute all 8 mandatory cross-portal E2E workflows, full authenticated Playwright E2E suite (`DEF-008`), full negative-access RLS suite, WCAG 2.1 AA, performance, and security regression gates (`tsc`, `eslint`, unit, DB/RLS, E2E, `next build` all PASS).
10. **Phase 15 (Release Readiness & Production Prep):** Produce deployment runbooks, rollback/DR plan, Supabase Pro/PITR & Vercel migration-first checklist (`ADR-011`), and final Project Acceptance Report — **stopping strictly before deployment until separate explicit production authorization is granted.**
