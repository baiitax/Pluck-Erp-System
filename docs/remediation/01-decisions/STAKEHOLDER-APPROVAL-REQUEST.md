# Stakeholder Approval Request Pack (Required Before Stage C/D Implementation)

To proceed cleanly from **Stage A (Audit Complete)** into **Stage C/D (Remediation & Phase 02+ Implementation)** without inventing any business rules, please review and approve the items below:

## Decision Group 1 — Immediate P0 Security Containment (Action Required Now)
- [ ] **`Q-01` / `DEF-001`:** Confirm privatization of `baiitax/pluck_erp` and `baiitax/Pluck-Agro-ERP` and rotation of all exposed MySQL, legacy staff, live ERP, Supabase, and Vercel credentials.

## Decision Group 2 — Architectural Baseline (`AD-01`–`AD-04`)
- [ ] **`AD-01` (Codebase Baseline):** Approve **Option A — Preserve & Refactor `baiitax/Pluck-Agro-ERP`** into the dual-portal (`/management/**` & `/operations/**`) PLUCK ERP 2.0 architecture (fixing `DEF-003`–`DEF-022` and building all Pluck Agro modules), OR select Option B (clean greenfield rebuild).
- [ ] **`AD-02` (Infrastructure):** Approve Supabase Pro Tier (always-on + PITR) for production and grant scoped Vercel deployment verification access.
- [ ] **`AD-03` (Privileged MFA):** Approve mandatory TOTP MFA for `Super Administrator`, `Management Administrator`, and `Finance` roles.
- [ ] **`AD-04` (Reversal-Only Accounting & NFRs):** Approve immutable reversal-only accounting (`BR-023`, no hard deletes) and Phase 01 NFR targets.

## Decision Group 3 — Disputed Pluck Agro Business Formulas (`Q-03`–`Q-08`, `Q-13`)
- [ ] **`Q-03` (`DISC-01`):** Select ONE canonical Stone Gum / Tsaki clean-yield formula (`A: clean + 0.8*stone_gum` recommended).
- [ ] **`Q-04` (`DISC-02`):** Confirm excluding `Pending` production logs from Dispatch & Export PO ATP until approved (`A` recommended).
- [ ] **`Q-05` (`DISC-10`):** Confirm whether Operations Raw Stock intake requires Management approval (`A` recommended) or remains auto-approved (`B`).
- [ ] **`Q-06` (`DISC-03`/`04`):** Confirm `waste_sales` stock deduction, 20% Stone Gum residual rule, and initial DB-managed waste unit prices.
- [ ] **`Q-07` (`DISC-05`):** Confirm unifying `Product_Transfer` into the main clean stock ledger (`A` recommended).
- [ ] **`Q-08` (`DISC-06`–`09`):** Approve Balance Sheet treatments for Pending Export POs (`DISC-06`), Net Imprest cash (`DISC-07`), Fixed Asset 20% NBV (`DISC-08`), and negative supplier balances as Liabilities (`DISC-09`).
- [ ] **`Q-13` (`CBR-11`):** Confirm configurable container payload defaulting to `22 MT` (`A` recommended).

## Decision Group 4 — Data Migration, Scope & Governance (`Q-02`, `Q-09`–`Q-12`, `Q-14`–`Q-15`)
- [ ] **`Q-02`:** Confirm timeline to deliver a fresh sanitized live MySQL dump.
- [ ] **`Q-09` & `Q-10`:** Provide classification for the `16` orphan `payment_records` and source bank IDs for the `5` zeroed `bank_instructions_logs` (or approve quarantine/legacy-unmapped flags).
- [ ] **`Q-11` & `Q-12`:** Approve retiring the 15 dead template/stub files (`11` HTML + `PG-238` + `3` empty PHP), building Stock Reconciliation & Bank CSV Import, and consolidating the 4 annual reports into 1 canonical parameterized report.
- [ ] **`Q-14` & `Q-15`:** Approve the 9-role RBAC hierarchy, confirm `Africa/Lagos` timezone, confirm off-repo cron status, and supply official PDF letterhead/signature guidelines.

## Safe Non-Blocked Work Available Immediately Upon `AD-01` Authorization
Even while Finance finalizes `Q-03`–`Q-10`, approving **`AD-01`** + **`Q-14`** immediately unlocks:
1. Phase 01 minor doc harmonization (`DEF-024`–`DEF-026`).
2. Phase 03 P0/P1 Auth & RLS security fixes (`DEF-003`, `DEF-004`, `DEF-005`, `DEF-010`, `DEF-011`, `DEF-012`, `DEF-018`) in isolated local env.
3. Phase 04 Dual-Portal Shell (`/management/**` & `/operations/**`), `react-icons` migration, Light/Dark theme, live search & notifications (`DEF-006`, `DEF-014`, `DEF-015`, `DEF-016`).
4. Phase 02 non-disputed core schema extensions (Private Storage buckets `DEF-009`, Dispatch/Waybills, Export Containers, Banking, Tickets).
