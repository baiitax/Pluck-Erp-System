# Wave 1C — Non-Disputed Database & Private Storage Foundations Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Branch:** `remediation/wave-1` (local only — uncommitted, unpushed)  
**Workstream Gate:** **`WAVE_1C_LOCAL_SCHEMA_AND_RLS = PASS` | `LIVE_STORAGE_HTTP_API = BLOCKED (LOCAL_DOCKER_UNAVAILABLE)`**

---

## 1. Executive Summary

Wave 1C delivered the private Supabase Storage foundation (`DEF-006`) and non-disputed normalized base database structures strictly within Section 7.1–7.3 boundaries — with **zero** disputed business formulas, valuation methods, ATP/stock-deduction triggers, or derived P&L views.

---

## 2. Private Supabase Storage & Document Registry (`DEF-006`)

- **Migration:** `supabase/migrations/0086_wave1c_storage_and_documents.sql`
- **4 Private Buckets (`public = false`):**
  1. `export-trade-docs` (`25 MB` max; PDF, PNG, JPEG, WebP, XLSX, DOCX)
  2. `operational-docs` (`15 MB` max; PDF, PNG, JPEG, WebP, CSV)
  3. `financial-docs` (`25 MB` max; PDF, PNG, JPEG, WebP, CSV, XLSX)
  4. `staff-records` (`10 MB` max; PDF, PNG, JPEG, WebP)
- **RLS & Helpers:**
  - `private.can_read_storage_bucket(bucket_id, object_path)` and `private.can_write_storage_bucket(bucket_id)` (`SECURITY DEFINER`, `SET search_path = public, pg_temp`, `PUBLIC`/`anon` EXECUTE revoked).
  - Enforced identically across `storage.objects` (when Supabase `storage` schema exists) and `public.documents` metadata registry (with `ENTITY` scope support and path-traversal `CHECK` constraint).
- **Server-Side Signed URL Service:**
  - `lib/storage/buckets.ts` — strict bucket allowlist, MIME/size validation, path traversal rejection (`..`, `\`, `/`, `\0`), TTL clamped `30s–300s`.
  - `services/documents/storage.ts` — `createSignedDocumentDownloadUrl()` & `createSignedDocumentUploadUrl()`, enforcing `requireActiveProfile()`, per-bucket RBAC, and immutable audit logging (`document.signed_url_issued` / `document.upload_url_issued`). Never returns public URLs.
  - `app/api/documents/signed-url/route.ts` — authenticated server endpoint returning short-lived signed URLs.

---

## 3. Non-Disputed Base Tables (`0087_wave1c_non_disputed_foundations.sql`)

| Table | Purpose | RLS Enabled | Disputed Logic Excluded |
|---|---|---|---|
| `public.tickets` | Internal recommendations & support tickets | **Yes** (`tickets.ticket.*`, `DEPARTMENT`, `OWN_RECORDS`, `ASSIGNED_RECORDS`) | None |
| `public.bank_accounts` | Company bank master register | **Yes** (`treasury.bank_account.*` / `treasury.payment.view`) | None |
| `public.bank_closing_balances` | Raw daily closing balance snapshots | **Yes** (`treasury.bank_account.*`) | No disputed net-cash / P&L formulas (`Q-09`, `BR-011`) |
| `public.export_shipments` | Base export shipment headers | **Yes** (`export.shipment.*`, `ENTITY` scope) | No disputed FX conversion / valuation formulas (`Q-10`, `BR-012`) |
| `public.dispatches` | Base outbound dispatch & waybill records | **Yes** (`dispatch.dispatch.*`, `WAREHOUSE` scope) | No disputed ATP/stock-deduction triggers (`BR-002`/`005`/`023`) |
| `public.logistics_expenses` | Raw per-dispatch logistics costs | **Yes** (`dispatch.dispatch.*` / `expenses.expense.*`) | No disputed margin/overhead allocation (`BR-010`) |

### Mandatory Section 7.2 Verification: Legacy `dispatch_sheet` Uniqueness Check
- **Source Audited:** `/home/user/docs/phase-00/database/data-quality.md` (Row 15) & `database-dictionary.csv` (Rows 127–149).
- **Finding:** Legacy `dispatch_sheet` contains **1 verified duplicate `waybill_no`** among 24 historical rows (`tracking_id` is `UNIQUE`, `waybill_no` is NOT unique).
- **Decision Implemented:** Kept `tracking_id` `UNIQUE` on `public.dispatches` and deliberately created a **NON-UNIQUE** index `dispatches_waybill_product_idx (waybill_no, product_id)` so historical duplicate or multi-product split-load waybills are NOT silently rejected prior to business owner confirmation. Verified directly in `tests/database/wave1c-storage-foundations.test.ts`.

---

## 4. Verification Results

| Check | Status | Details |
|---|---|---|
| Empty-DB migration apply (`0001`–`0087`) | **PASS** | `9` PGlite suites / `166/166` tests PASS |
| Private buckets (`public = false`) & `storage.objects` RLS | **PASS (SQL/PGlite)** | Verified in PGlite with bootstrapped `storage` schema |
| Bucket/MIME/size/path-traversal unit tests | **PASS** | `tests/unit/wave1c-storage-service.test.ts` (`4/4` PASS; total `15` suites / `197/197` PASS) |
| Live Supabase Storage HTTP binary upload & signed URL download | **BLOCKED** | `LOCAL_DOCKER_UNAVAILABLE` (requires `docker` + `supabase start` or staging Storage runtime) |
