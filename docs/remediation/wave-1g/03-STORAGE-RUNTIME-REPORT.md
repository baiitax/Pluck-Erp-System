# Wave 1G — Track C: Real Supabase Storage Runtime Acceptance Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Overall Track C Status:** **`BLOCKED BY INFRASTRUCTURE (NOT EXECUTED)`**

---

## 1. Blocker Reason

Real local Supabase Storage HTTP API requires Docker Engine + Supabase CLI (`supabase start`). Neither is installed in this sandbox (`00-PREFLIGHT-AND-ENVIRONMENT-REPORT.md`).

Per Wave 1G governance: **Track C is NOT claimed passed.**

---

## 2. Independent Pre-Execution Audit of `scripts/wave1f/verify-storage-runtime.mjs` & Storage Code

| Sub-Track | Live Runtime Status | Static / PGlite / Unit Supporting Evidence | Independent Findings / Gaps |
|---|---|---|---|
| **C1 — Four Private Buckets (`public = false`)** | `BLOCKED BY INFRASTRUCTURE` | `0086` creates all 4 buckets (`export-trade-docs`, `operational-docs`, `financial-docs`, `staff-records`) with `public = false`; PGlite (`wave1c-storage-foundations.test.ts`) verified `storage.buckets` rows and `storage.objects` RLS policies. | `verify-storage-runtime.mjs` checks all 4 buckets and anonymous upload denial. |
| **C2 — Binary Upload & Download** | `BLOCKED BY INFRASTRUCTURE` | `lib/storage/buckets.ts` & `services/documents/storage.ts` validate bucket, MIME allowlist, max file size, and path safety; unit tests (`wave1g-independent-acceptance.test.ts` C4) passed. | `verify-storage-runtime.mjs` tests authorized PDF upload to `operational-docs`, cross-bucket denial to `financial-docs`, and SHA-256 download integrity, but omits invalid MIME, oversized file, duplicate path, and metadata registration failure tests (`W1G-007`). |
| **C3 — `ENTITY` Scope Isolation (Entity A vs Entity B)** | `BLOCKED BY INFRASTRUCTURE` | `0088` (§8) updated `private.can_read_storage_bucket()` to check `public.documents` via `private.has_entity_permission(...)`; `services/documents/storage.ts` falls back to RLS-filtered `public.documents` lookup; PGlite verified Entity A allow / Entity B deny (`wave1f-remediation.test.ts`). | `verify-storage-runtime.mjs` does **not** yet exercise two-entity `ENTITY`-scope isolation against live Storage HTTP (`W1G-007`). |
| **C4 — `staff-records` `<uuid>/<filename>` Validation** | `BLOCKED BY INFRASTRUCTURE` | Enforced in `services/documents/storage.ts:44–52` (application layer) and `isSafeStorageObjectPath()`. | **Finding `W1G-006` (P3):** `storage.objects` `wave1c_storage_insert` and `wave1c_storage_update` (`0086:220`, `0088:652`) call `private.can_write_storage_bucket(bucket_id)` without passing `name`, so `<uuid>/<filename>` is not enforced at the database Storage RLS layer for direct Storage API calls by HR writers. |
| **C5 — Signed URLs & Expiry** | `BLOCKED BY INFRASTRUCTURE` | `clampSignedUrlTtl()` enforces `30s–300s` (`default 120s`); `createSignedDocumentDownloadUrl()` logs `document.signed_url_issued` audit event. | `verify-storage-runtime.mjs` creates a `2s` signed URL directly via Storage API, verifies SHA-256 download before expiry, waits `3s`, and asserts non-200 after expiry. **Platform Note:** Supabase Storage signed URLs are self-contained HMAC tokens valid until `exp`; revoking a user's DB role does not retroactively invalidate an already-issued signed URL before its TTL expires (`max 300s`), which is why short TTL clamping (`<= 300s`) is an essential mitigating control. |

---

## 3. Reproducible Execution Command (Docker Workstation)

```bash
cd /home/user/pluck-agro-erp
supabase start && supabase db reset
export NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="<local-anon-key-from-supabase-status>"
export SUPABASE_SERVICE_ROLE_KEY="<local-service-role-key-from-supabase-status>"
node scripts/wave1f/verify-storage-runtime.mjs
```
