# Stage A — Project Acquisition & Independent Baseline Verification Report

**Audit Date:** 2026-11-29 (Africa/Lagos)  
**Audit Posture:** Strict Read-Only Forensic Verification (zero code, schema, Supabase, Vercel, or Git mutations).  
**Sources Inspected Independently:**
1. Workspace filesystem: `/home/user/docs/` (`phase-00/`, `phase-01/`, `project-review/`).
2. Legacy PHP/MySQL repository: `https://github.com/baiitax/pluck_erp` (read-only clone at commit `cb0e0db67b8d1f9986fe68afb94cfaecd181e1d7`, dated `2026-09-01`).
3. Target Next.js/Supabase repository: `https://github.com/baiitax/Pluck-Agro-ERP` (read-only clone at commit `68302a64725b464b8ecd93f40f6e6ff6fc073ed1`, dated `2026-11-18`).

## 1. Critical Executive Discovery
Independent acquisition revealed a **three-way structural split** that MUST be resolved before remediation implementation proceeds:
1. **Legacy Reference System (`baiitax/pluck_erp @ cb0e0db`):** **STILL PUBLICLY CLONEABLE** on GitHub with its full production SQL dump (`sql/pluckag1_erp_system.sql`, 3,077 rows, 5/6 plaintext/short staff passwords) and embedded credentials (`SEC-001` / `Q-01` — P0 STILL OPEN).
2. **Existing ERP 2.0 Codebase (`baiitax/Pluck-Agro-ERP @ 68302a6`):** **ALSO STILL PUBLICLY CLONEABLE** on GitHub (containing `docs/live-users-and-vercel.md` with live account details — `DEF-001` STILL OPEN). It implements **135 pages, 83 SQL migrations (137 tables), 65 services, and 28 test files**, BUT was built along a **clean-room generic ERP roadmap ("Phases 0–5": Governance, Master Data, Procurement, Factory/Inventory/Production, Quality)** with a single `/dashboard` shell (`0` `/management` routes, `0` `/operations` routes), `lucide-react` instead of `react-icons`, `0` Supabase Storage buckets, `0` PDF endpoints, `11` stub placeholder pages, and only **`15/239` (6.3%)** full parity with Pluck Agro's real legacy business workflows.
3. **Workspace Documentation Baseline (`/home/user/docs/`):** Contains **117 files** across `phase-00/` (29 files), `phase-01/` (67 files), and `project-review/` (21 files), with **no Git repository or application code inside `/home/user`**.

## 2. Independent Recalculation of Legacy Baseline (Verified Directly From Source)

| Metric | Previously Reported | Independently Recalculated | Verification Verdict |
|---|---:|---:|---|
| Total `.php` files in legacy repo (incl. vendor libs) | — | **321** (`249` app/wrapper + `72` vendor/FPDF/QR/Mailer) | `VERIFIED` |
| Total `.html/.htm` files in legacy repo | — | **15** (`11` tracked template HTML + `4` vendor HTML) | `VERIFIED` |
| Phase 00 tracked legacy pages (`page-inventory.csv`) | `260` | **260** (`249` PHP + `11` HTML; `0` missing; `0` untracked non-lib files) | `VERIFIED` |
| Phase 00 tracked legacy features (`feature-coverage.csv`) | `239` | **239** (`FT-001`–`FT-239`, incl. 55 PDF features) | `VERIFIED` |
| SQL dump file (`sql/pluckag1_erp_system.sql`) | `1` file | **1** file (`558,992` bytes, dated `2026-09-01`) | `VERIFIED` |
| MySQL `CREATE TABLE` tables | `36` | **36** | `VERIFIED` |
| MySQL total columns | `357` | **357** | `VERIFIED` |
| MySQL Primary Keys (`ALTER TABLE ADD PRIMARY KEY`) | `36` | **36** | `VERIFIED` |
| MySQL Foreign Keys (`CREATE` + `ALTER`) | `0` | **0** | `VERIFIED` |
| Total SQL data rows (`INSERT INTO` state-machine parse) | `3,077` | **3,077** across `29` populated tables (`7` empty tables) | `VERIFIED` |
| Empty SQL tables | `7` | **7** (`chart_of_accounts`, `export_ledger`, `inventory_valuation`, `raw_stock_purchases`, `sales_invoices`, `stock_counts`, `stock_reconciliation`) | `VERIFIED` |
| PHP-referenced underscore tables absent from SQL dump | `8` | **8** (`bank_transaction`, `stock_levels`, `inventory_items`, `annual_closing_stock`, `bank_category`, `daily_expense`, `closing_tonnage`, `powder_products_price`) | `VERIFIED` |
| `employee_table` staff accounts & privilege tokens | `6` / `2` tokens | **6** accounts (`4` Mgmt Admin token, `2` Ops Staff token; `5/6` short/plaintext passwords) | `VERIFIED` |
| Orphan `payment_records` (`payable_id` not in `payables`) | `16 / 70` | **16 / 70** (`payables` = `19` rows) | `VERIFIED` |
| Corrupted `bank_instructions_logs` (`source_bank_id = 0`) | `5 / 5` | **5 / 5** (`['0','0','0','0','0']`) | `VERIFIED` |
| Key transaction counts (`daily_log_sheet` / `stock_sheet` / `dispatch_sheet` / `purchase_order` / `general_expenses`) | `152` / `138` / — / `17` / `2,195` | **152** / **138** / **24** / **17** / **2,195** | `VERIFIED` *(corrected exact `dispatch_sheet = 24`)* |
