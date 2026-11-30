# Phase 01 Documentation Remediation Specification (`DEF-023`–`DEF-026`)

*Audit specification ONLY — `/home/user/docs/phase-01/` has NOT been edited during Stage C. Apply these exact surgical edits ONLY upon Wave 1A authorization.*

## 1. `DEF-023` (`P1`) — Dual-Track Phase Numbering & Codebase Alignment
- **Actual Target Files:** `/home/user/docs/phase-01/README.md`, `PHASE-01-FINAL-REPORT.md`, `10-decisions/unresolved-decisions.md`.
- **Observed Behavior:** Phase 01 docs were authored independently of `baiitax/Pluck-Agro-ERP @ 68302a6` and did not map `REPO-P0..P5` onto canonical `Phase 00`–`Phase 15`.
- **Exact Correction (Wave 1A):** Add cross-reference link to `AUTHORITATIVE-PHASE-MAPPING.md`; record `AD-01 = APPROVED (Preserve & Refactor Pluck-Agro-ERP)` and `AD-03 = APPROVED (Privileged MFA)` while keeping all other `Q-01`–`Q-15` / `AD-02` / `AD-04` explicitly `UNRESOLVED`.
- **Acceptance Criterion:** Zero numbering ambiguity between `docs/phase-01/`, `docs/remediation/`, and `Pluck-Agro-ERP/docs/`.

## 2. `DEF-024` (`P2`) — Feature Disposition Taxonomy Normalization
- **Actual Target File:** `/home/user/docs/phase-01/01-functional-requirements/requirements-traceability.csv` (`239` rows, `FT-001`–`FT-239`) & `functional-requirements.md`.
- **Observed Discrepancy (Verified Directly Against CSV):**
  | Original Phase 01 Value | Row Count | Exact Approved Section 3.1 Value | Rationale (Zero Silent Reclassification) |
  |---|---:|---|---|
  | `PRESERVE_AND_MODERNIZE` | `152` | `PRESERVE_AND_MODERNIZE` | Already compliant; keep exact value. |
  | `MODERNIZE (Authenticated PDF + Storage)` | `55` | `REPLACE_WITH_APPROVED_EQUIVALENT` | Replaces 55 unauthenticated FPDF scripts (`SEC-004`) with authenticated server-side PDF Route Handlers (`ADR-010`). Move `"Authenticated PDF + Storage"` detail into `notes` column. |
  | `PRESERVE_PENDING_RULE_APPROVAL` | `24` | `REPAIR_WITH_APPROVAL` | Preserves legacy feature scope while explicitly flagging disputed calculation (`Q-03`–`Q-08`, `Q-12`, `Q-13`) requiring stakeholder approval before implementation. |
  | `REPAIR_PENDING_DECISION (Q-11)` | `8` | `REPAIR_WITH_APPROVAL` | Broken/empty legacy modules gated on `Q-11` approval (`Build` vs. `Retire`). |
- **Verified Reference:** Already normalized with `0` taxonomy violations in `/home/user/docs/remediation/02-traceability/FEATURE-IMPLEMENTATION-REGISTER.csv`.
- **Acceptance Criterion:** Automated CSV check confirms `100%` of `239` rows in `requirements-traceability.csv` use ONLY `{PRESERVE, PRESERVE_AND_MODERNIZE, REPAIR_WITH_APPROVAL, RETIRE_WITH_APPROVAL, REPLACE_WITH_APPROVED_EQUIVALENT}` with `notes` preserving all legacy rationale.

## 3. `DEF-025` (`P2`) — Individual Itemization of `DISC-01`–`DISC-10`
- **Actual Target File:** `/home/user/docs/phase-01/10-decisions/unresolved-decisions.md`.
- **Observed Behavior:** Verified only `6` distinct `DISC-XX` tokens appeared in `unresolved-decisions.md` because `DISC-06`, `DISC-07`, `DISC-08`, and `DISC-09` were abbreviated as `"DISC-06–09"` inside the `Q-08` table cell.
- **Exact Correction (Wave 1A):** Expand `Q-08` and add an explicit 10-row `DISC-01` through `DISC-10` sub-table matching `/home/user/docs/remediation/01-decisions/BUSINESS-RULE-RECONCILIATION.md` so every single discrepancy has its own independent row, source evidence, options, impact, and `UNRESOLVED` status (zero invented answers).
- **Acceptance Criterion:** Regex scan confirms all 10 explicit IDs (`DISC-01`..`DISC-10`), all 15 `Q-01`..`Q-15`, and all 4 `AD-01`..`AD-04` appear individually in `unresolved-decisions.md`.

## 4. `DEF-026` (`P3`) — Exact Count & Description of `12` Retired Template Routes
- **Actual Target File:** `/home/user/docs/phase-01/06-application-design/route-inventory.md` (Section 1 table row `Retired Bootstrap Demo HTML (Q-11)`).
- **Observed Behavior:** Summarized the `12` `RETIRED_TEMPLATE` rows as `"12 obsolete HTML files"`, whereas exact verification of `route-inventory.csv` proves they are **`11` `.html` Bootstrap demo pages (`PG-250`–`PG-260`) + `1` `.php` Bootstrap template contact stub (`PG-238: Operation/forms/contact.php`)**.
- **Exact Correction (Wave 1A):** Update `route-inventory.md` Section 1 and `PHASE-01-FINAL-REPORT.md` Section 9 wording to: `"12 retired template files (11 Bootstrap HTML demos PG-250–PG-260 + 1 PHP contact template stub PG-238; disposition RETIRE_WITH_APPROVAL pending Q-11)"`.
- **Acceptance Criterion:** Exact parity between `route-inventory.md`, `route-inventory.csv`, and `LEGACY-TO-NEW-PAGE-MAP.csv`.
