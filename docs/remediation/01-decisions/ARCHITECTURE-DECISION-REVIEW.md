# Architecture Decision Review (`ADR-001`–`ADR-011` + `AD-01`–`AD-04`)

| ADR | Decision Summary | Alignment With Charter | Alignment With Existing `Pluck-Agro-ERP` | Approval Status | Action Needed |
|---|---|---|---|---|---|
| `ADR-001` | Modular Monolith | **ALIGNED** | **ALIGNED** (single Next.js + single PG) | `APPROVED` (direction) / `PROPOSED` (modules) | Refactor oversized action files (`DEF-022`) |
| `ADR-002` | Dual Portals (`/management/**` & `/operations/**`) | **ALIGNED** | **CONFLICT (`DEF-006`):** Prototype has single `/dashboard` | `APPROVED` (direction) / `PROPOSED` (App Router split) | Refactor into `(management)` & `(operations)` route groups under `AD-01` |
| `ADR-003` | Supabase Pro Platform (Always-On + PITR) | **ALIGNED** | **CONFLICT (`DEF-002`):** Free-tier auto-paused (HTTP 503) | `PROPOSED` (`AD-02`) | Approve Pro Tier budget |
| `ADR-004` | Hardened Auth + 9-Role RBAC + DB Revocation | **ALIGNED** | **CONFLICT (`DEF-003`, `DEF-004`, `DEF-005`, `DEF-010`)** | `PROPOSED` (`Q-14`, `AD-03`) | Enforce `is_active_principal()` with `auth.jwt()` + `employment_status` |
| `ADR-005` | User-Scoped RLS Client Default + Gated Admin Client | **ALIGNED** | **PARTIAL (`DEF-018`):** Phase 0/1 reads lacked `requirePermission()` | `PROPOSED` | Add `requirePermission()` to all read/write services |
| `ADR-006` | Centralized Server Services + PG `NUMERIC` RPCs | **ALIGNED** | **PARTIAL (`DEF-007`):** Missing Pluck Agro formulas | `PROPOSED` | Implement canonical Pluck Agro calculations after `Q-03`–`Q-08` |
| `ADR-007` | Pessimistic-Locked Atomic RPCs & Reversal-Only Ledger | **ALIGNED** | **PARTIAL:** Inventory movements exist; finance/dispatch absent | `PROPOSED` (`AD-04`) | Approve reversal-only accounting & implement all 8 RPCs |
| `ADR-008` | Immutable Append-Only `audit_logs` + Formula-Safe CSV | **ALIGNED** | **ALIGNED** (reusable in prototype) | `PROPOSED` | Extend to all new Pluck Agro modules & PDF exports |
| `ADR-009` | 4 Private Supabase Storage Buckets + Signed URLs | **ALIGNED** | **MISSING (`DEF-009`):** `0` buckets in migrations | `PROPOSED` | Add Storage bucket DDL + RLS in Phase 02/03 |
| `ADR-010` | Unified SQL Views + Server-Side Vector PDFs (`55` docs) | **ALIGNED** | **MISSING (`DEF-021`):** `0` PDF endpoints | `PROPOSED` (`Q-12`, `Q-15`) | Build `/api/documents/{portal}/{docType}` in Phase 11 |
| `ADR-011` | Vercel + Migration-First CI/CD Pipeline | **ALIGNED** | **CONFLICT (`DEF-002`, `DEF-008`):** Code pushed before migrations; 0 auth E2E | `PROPOSED` | Enforce migration-first gate + authenticated E2E |
