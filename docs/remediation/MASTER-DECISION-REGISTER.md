# Master Decision Register (Consolidated Root Index)

**Full Structured Register With All 12 Required Columns:** [`01-decisions/MASTER-DECISION-REGISTER.md`](./01-decisions/MASTER-DECISION-REGISTER.md)  
**Itemized Discrepancies (`DISC-01`–`DISC-10`):** [`01-decisions/BUSINESS-RULE-RECONCILIATION.md`](./01-decisions/BUSINESS-RULE-RECONCILIATION.md)  
**Actionable Sign-Off Pack:** [`01-decisions/STAKEHOLDER-APPROVAL-REQUEST.md`](./01-decisions/STAKEHOLDER-APPROVAL-REQUEST.md)

## Executive Decision Count Summary
| Category | IDs | Count | Approved | Unresolved | Deferred |
|---|---|---:|---:|---:|---:|
| Stakeholder Business & Data Questions | `Q-01`–`Q-15` | **15** | `0` | **15** | `0` |
| Legacy Calculation & Accounting Discrepancies | `DISC-01`–`DISC-10` | **10** | `0` | **10** | `0` |
| Phase 01 & Remediation Architectural Decisions | `AD-01`–`AD-04` | **4** | `0` | **4** | `0` |
| Architecture Decision Records (`ADR-001`–`ADR-011`) | `ADR-001`–`ADR-011` | **11** | `2` *(direction only)* | **9** *(+2 detail)* | `0` |
| **Total Tracked Governance Items** | — | **40** | **2** *(partial)* | **38** | **0** |

## Highest-Priority Decisions Required Immediately
1. **`Q-01` (`P0`):** Privatize `baiitax/pluck_erp` & `baiitax/Pluck-Agro-ERP` and rotate all exposed credentials.
2. **`AD-01` (`P1`):** Approve **Option A — Preserve & Refactor `baiitax/Pluck-Agro-ERP`** into dual portals (`/management/**` & `/operations/**`) vs. clean greenfield rebuild.
3. **`Q-03`–`Q-08`, `Q-13` (`P1` — `DISC-01`–`DISC-10`):** Lock canonical Stone Gum/Tsaki yield, Pending log stock rules, Raw intake approval gate, Waste stock/pricing, Transfer ledger unification, Balance Sheet policies, and 22 MT payload.
4. **`Q-02`, `Q-09`, `Q-10`, `Q-11` (`P1`):** Fresh live MySQL dump + triage of `16` orphan `payment_records`, `5/5` zeroed `bank_instructions_logs`, and `15` dead templates/stubs.
5. **`Q-12`, `Q-14`, `Q-15`, `AD-02`–`AD-04` (`P1`/`P2`):** 9-role RBAC, Supabase Pro Tier, privileged MFA, reversal-only accounting, annual report consolidation, PDF letterheads & timezone.

---

## Stage C Decision Status Addendum (2026-11-29 — Non-Destructive Update)
*Historical Stage A register above is preserved verbatim. The following owner decisions were recorded at Stage C entry (execution remains NOT YET AUTHORIZED pending Wave 1 go-ahead):*

| Decision ID | Updated Status (`2026-11-29`) | Recorded Direction | Execution Boundary |
|---|---|---|---|
| **`AD-01`** | **`APPROVED`** *(Not Authorized to Execute Yet)* | Option A — Preserve and refactor `baiitax/Pluck-Agro-ERP` (no greenfield rebuild). | Awaiting explicit Wave 1 implementation authorization. |
| **`AD-03`** | **`APPROVED`** *(Not Authorized to Execute Yet)* | MFA is mandatory for privileged users (`requires_mfa = true`, AAL2 enforced in UI & RLS). | Awaiting explicit Wave 1B implementation authorization. |
| **`Q-01`** | **`UNRESOLVED — OWNER ACTION PENDING`** | Project owner will personally handle repo privatization and credential rotation. | Remains `UNRESOLVED` until owner provides containment evidence (`stage-c-wave-1-audit/OWNER-ACTION-Q01-CONTAINMENT-CHECKLIST.md`). |
| **`Q-02`–`Q-15`, `DISC-01`–`DISC-10`, `AD-02`, `AD-04`** | **`UNRESOLVED`** | Unchanged — zero business rules invented or silently closed. | Verified in `docs/phase-00/decisions/unresolved-questions.md`: `Q-14` = Granular Role Hierarchy; `Q-15` = External Jobs, PDF Letterheads & Timezone (`Africa/Lagos`). |
