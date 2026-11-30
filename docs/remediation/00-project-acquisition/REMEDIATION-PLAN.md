# High-Level Stage A–F Remediation Strategy

1. **Stage A (Completed Now — Audit Only):** Independently verified `pluck_erp` (`cb0e0db`), `Pluck-Agro-ERP` (`68302a6`), `docs/phase-00/`, `docs/phase-01/`, and `docs/project-review/`; produced all acquisition, decision, defect, traceability, and roadmap registers under `docs/remediation/`.
2. **Immediate Stakeholder Gate (Before Any Code Changes):**
   - Execute **P0 Security Containment** (`Q-01` / `DEF-001`): privatize both GitHub repos, rotate all leaked passwords/DB credentials/tokens, purge `docs/live-users-and-vercel.md` secrets from history.
   - Sign off **`AD-01`** (**Recommended:** *Preserve & Refactor `baiitax/Pluck-Agro-ERP` into a clean Git workspace* rather than discarding 83 migrations, PGlite tests, BigInt math, and Governance/Master-Data services — restructuring routes into `/management/**` & `/operations/**`, fixing `DEF-003`–`DEF-010`, swapping `lucide-react` → `react-icons`, and adding Pluck Agro's authentic domain schemas/modules).
   - Sign off **`Q-03`–`Q-15`** & **`AD-02`–`AD-04`** (or formally defer non-blocking items with isolated boundaries).
3. **Stage C (Foundation & Phase 01 Doc Remediation):** Harmonize the 3 minor Phase 01 doc gaps (`DEF-024`–`DEF-026`) and reconcile the phase numbering map (`Pluck-Agro-ERP` internal Phases 0–5 mapped cleanly onto Master Remediation `Phase 00`–`Phase 15`).
4. **Stage D (Sequential Phase 02–13 Implementation in Isolated Local Env):** Execute strictly in dependency order:
   - `Phase 02` Physical DB Schema & Pluck Agro Domain Extensions (preserving verified migrations, adding Export POs, 9-grade Cleaning Logs, Waste Sales, Dispatch/Waybills, Banking/FX, Expenses/Imprest, Payables/Payments, Fixed Assets, Investments, Tickets, Storage buckets).
   - `Phase 03` Auth, 9-Role RBAC & RLS Security Remediation (`DEF-003`, `DEF-004`, `DEF-005`, `DEF-010`, `DEF-011`, `DEF-012`, `DEF-018`).
   - `Phase 04` Dual-Portal Shell (`/management/**` & `/operations/**`), Design System (`react-icons`, Light/Dark theme, live search & notifications — `DEF-006`, `DEF-014`, `DEF-015`, `DEF-016`).
   - `Phase 05`–`Phase 11` Complete vertical slices (Master Data → Procurement → Inventory → 9-Grade Production → Sales/Export PO/Dispatch/Logistics → Finance/Banking/Expenses/Assets → Reporting & 55 Authenticated PDFs + Storage Vault).
   - `Phase 12` Controlled Legacy Data Migration Pipeline & Reconciliation (`Q-02`, `Q-09`, `Q-10`).
   - `Phase 13`–`Phase 15` End-to-End Cross-Portal Integration, Full QA Suite (including authenticated Playwright E2E + full negative-access RLS tests — `DEF-008`), and Production Release Readiness Package (deployment strictly gated on separate explicit authorization).
