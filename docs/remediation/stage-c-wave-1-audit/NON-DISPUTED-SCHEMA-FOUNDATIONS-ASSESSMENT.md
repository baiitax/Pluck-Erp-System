# Workstream C — Non-Disputed Schema Foundations Assessment

**Critical Governance Rule (Section 5C):** Never embed an unresolved business rule (`Q-03`–`Q-13`, `DISC-01`–`DISC-10`, `AD-04`) into physical views, RPCs, or financial/inventory calculations. Full table-by-table classification is in [`DATABASE-IMPLEMENTATION-DEPENDENCY-MATRIX.csv`](./DATABASE-IMPLEMENTATION-DEPENDENCY-MATRIX.csv).

## 1. Domain-by-Domain Forensic Assessment

### Domain 1 — Tickets & Recommendations (`SAFE` for Wave 1C)
- **Existing Assets in `Pluck-Agro-ERP`:** `public.notifications` exists (`0048_procurement_support.sql`), **0** ticket tables exist (legacy `ticket` table has `1` row).
- **Missing Objects:** `public.tickets` (`ticket_no`, `portal_origin`, `category`, `subject`, `description`, `priority`, `status`, `created_by`, `assigned_to`, `resolved_at`, `legacy_id`) + `public.ticket_comments` + RLS (`OWN_RECORDS`/`ASSIGNED_RECORDS`/`GLOBAL`).
- **Business-Rule Dependency:** **NONE.** 100% independent of all disputed calculations. **Verdict: `SAFE`.**

### Domain 2 — Banking (`CONDITIONALLY SAFE` — Split Base Tables vs. Disputed Views/Logs)
- **Existing Assets in `Pluck-Agro-ERP`:** `public.currencies` & `public.exchange_rates` exist (`0036_commercial_references.sql`); `public.supplier_bank_accounts` exists (`0031_suppliers.sql`); **0** company bank account, closing-balance, or bank-instruction tables exist (`app/(dashboard)/treasury/page.tsx` is a `1,067 B` stub).
- **Safe Base Tables (Wave 1C):** `public.bank_accounts` (company NGN/USD accounts, linked to `currencies`), `public.bank_closing_balances` (daily closing balance snapshots with `UNIQUE(bank_account_id, balance_date)`).
- **Blocked Parts (Defer to Wave 2):**
  - `bank_instructions_logs.source_bank_account_id` nullability / legacy mapping flag depends on **`Q-10`** (`5/5` legacy rows corrupted to `0`).
  - Bank CSV Statement Import table (`bank_transaction`) depends on **`Q-11`** (Build vs. Retire).
  - 3-Tier Liquidity & Balance Sheet cash views depend on **`Q-08` (`DISC-06`, `DISC-07`)**.
- **Verdict: `CONDITIONALLY SAFE`** (base `bank_accounts` & `bank_closing_balances` safe; instruction log FK, CSV import & liquidity views blocked).

### Domain 3 — Export Containers (`CONDITIONALLY SAFE` — Split Shipment Tracking vs. 22 MT ROI)
- **Existing Assets in `Pluck-Agro-ERP`:** **0** export container tables (`app/(dashboard)/export/page.tsx` is a `1,040 B` stub; legacy `export_ledger` is empty). `delivery_terms` & `payment_terms` exist (`0036`).
- **Safe Base Tables (Wave 1C):** `public.export_shipments` (`container_no`, `seal_no`, `shipping_line`, `vessel_name`, `port_of_loading`, `port_of_discharge`, `etd`, `eta`, `bl_number`, `nxp_number`, `milestone_status`, `customer_id`, `legacy_id`) linked to `export-trade-docs` Storage bucket.
- **Blocked Parts (Defer to Wave 2):**
  - Export Container Cost & ROI Calculator (`cost_parameters` & ROI view) depends on **`Q-13`** (whether `22 MT` payload is hardcoded or configurable).
  - Foreign key to `export_purchase_orders` depends on Wave 2 Export Sales PO schema.
- **Verdict: `CONDITIONALLY SAFE`** (base shipment & trade-doc tracking safe; ROI calculator blocked on `Q-13`).

### Domain 4 — Dispatch & Waybills (`CONDITIONALLY SAFE` — Base Header DDL Safe; Stock RPCs BLOCKED)
- **Existing Assets in `Pluck-Agro-ERP`:** **0** dispatch/waybill tables (`app/(dashboard)/dispatch/page.tsx` is a `1,059 B` stub; legacy `dispatch_sheet` has `24` rows).
- **Safe Base Table Design (Wave 1C Draft Only):** `public.dispatches` (`waybill_no`, `dispatch_date`, `customer_id`, `product_id`, `quantity_kg`, `truck_no`, `driver_name`, `driver_phone`, `destination`, `status`, `override_reason`, `legacy_id`) with verified composite constraint `UNIQUE (waybill_no, product_id)` (`BR-008`, `CBR-07` — already `VERIFIED`).
- **Strictly Blocked Parts (Defer to Wave 2):**
  - Atomic `post_dispatch` stock-availability check & deduction RPC **CANNOT be finalized** until **`Q-03` (`DISC-01` Stone Gum yield)**, **`Q-04` (`DISC-02` Pending logs in stock)**, **`Q-07` (`DISC-05` Transfers ledger)**, and **`AD-04` (Reversal-only ledger)** are approved!
- **Verdict: `CONDITIONALLY SAFE`** (base waybill schema & duplicate constraint verified; stock-deduction RPC & views strictly `BLOCKED`).

### Domain 5 — Logistics (`CONDITIONALLY SAFE` — Base Expense Table Safe; Financial Allocation BLOCKED)
- **Existing Assets in `Pluck-Agro-ERP`:** **0** logistics expense tables (legacy `logistics_expenses` has `2` rows).
- **Safe Base Table (Wave 1C):** `public.logistics_expenses` (`dispatch_id`, `expense_date`, `carrier_name`, `category`, `amount`, `currency_code`, `status`, `receipt_document_id`, `legacy_id`) linked to `operational-docs` Storage bucket.
- **Blocked Parts (Defer to Wave 2):** COGS / P&L & Annual Report aggregation views depend on **`Q-08`** and **`Q-12`**.
- **Verdict: `CONDITIONALLY SAFE`.**

## 2. Strictly Blocked Domains (DO NOT Touch in Wave 1)
- **9-Grade Daily Cleaning Log & Clean Yield Views (`Q-03`, `Q-04`, `Q-06`)**
- **Waste Sales Stock Deduction & Waste Unit Pricing (`Q-06` / `DISC-03`, `DISC-04`)**
- **Raw Material Approval Gate (`Q-05` / `DISC-10`)**
- **Unified Clean Transfer & Physical Reconciliation Ledger (`Q-07` / `DISC-05`, `Q-11`)**
- **Balance Sheet, IAS 2 Valuation, 5.5x EV, A/R, Imprest, Fixed Assets & Negative Supplier Liabilities (`Q-08` / `DISC-06`–`09`, `Q-09`, `AD-04`)**
