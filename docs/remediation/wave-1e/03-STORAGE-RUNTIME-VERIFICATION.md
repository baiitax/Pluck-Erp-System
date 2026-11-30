# Wave 1E — Track C: Real Local Supabase Storage Verification Report

**Date:** 2026-11-29 (Africa/Lagos)  
**Scope:** Wave 1C & `DEF-006` (Private Storage Buckets, Binary Upload, Signed Download, Expiry, Metadata)  
**Track C Verdict:** **`BLOCKED` (`LOCAL_TOOLING_UNAVAILABLE`)**

---

## 1. Runtime Infrastructure Status

- Real local Supabase Storage HTTP API requires `docker` + `supabase` CLI (`supabase start`).
- Preflight confirmed `LOCAL_TOOLING_UNAVAILABLE`. Per Section 6, SQL/PGlite policy tests do **not** establish real Storage HTTP API behavior; therefore Track C is strictly marked **`BLOCKED`**.

---

## 2. Verification Matrix (Runtime vs. Independent Code/SQL Audit)

| Section | Check Item | Runtime Status | Independent Static / PGlite Observations |
|---|---|---|---|
| **6.1** | 4 Private buckets (`export-trade-docs`, `operational-docs`, `financial-docs`, `staff-records`), `public = false`, `storage.objects` RLS | **BLOCKED (HTTP API)** / **PASS (SQL schema)** | `0086_wave1c_storage_and_documents.sql:155–245` seeds all 4 buckets with `public = false`, MIME allowlists, size caps (10–25 MB), and enables `storage.objects` RLS (`SELECT`, `INSERT`, `DELETE`) when `storage` schema exists. |
| **6.2** | Real binary upload (authorized, anonymous denial, unauthorized role, MIME/size/path validation, byte integrity) | **BLOCKED** | `services/documents/storage.ts:91–131` validates bucket, MIME, size, unsafe path, and RBAC before `createSignedUploadUrl()`. **Note (`W1E-009` — P2):** `storage.objects` has no `UPDATE` policy (needed if `upsert: true` is ever used), and `createSignedDocumentUploadUrl()` does not enforce `staff-records` user-prefix or couple with a `public.documents` metadata row. |
| **6.3** | Real signed URL creation, binary download, byte validation, expiry (`30s`–`300s`), unauthorized denial | **BLOCKED** | `services/documents/storage.ts:46–86` clamps TTL to `30s`–`300s` and logs `document.signed_url_issued`. **Note (`W1E-009` — P2):** `assertBucketReadAccess()` checks `principal.permissions` (flattened across all scopes) and omits `ENTITY`-scoped document grants, while `storage.objects` RLS (`can_read_storage_bucket`) checks only `GLOBAL` permissions (`private.has_permission`) or `staff-records` self-prefix — creating a mismatch for `ENTITY`-scoped document viewers! |
| **6.4** | `public.documents` metadata ownership, constraints, audit, deletion | **BLOCKED (Storage sync)** / **PASS (SQL schema)** | `public.documents` enforces safe path (`not like '/%'`, `not like '%..%'`), positive size `<= 25 MiB`, unique `(bucket_id, object_path)`, and RLS. No orphan-cleanup or atomic object/metadata transaction exists yet (`INFO`). |

---

## 3. Track C Acceptance Verdict

**`BLOCKED` (`LOCAL_TOOLING_UNAVAILABLE`)** — Must be executed against a live Dockerized local Supabase Storage API (`supabase start`) with real binary fixtures, byte-for-byte SHA-256 verification, and short TTL expiry checks.
