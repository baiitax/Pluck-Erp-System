# P0 & P1 Blocker Register

## P0 — Critical Blockers (Immediate Containment Required)
1. **`P0-BLK-01` (`Q-01` / `SEC-001` / `DEF-001`):** Both `https://github.com/baiitax/pluck_erp` (legacy SQL dump + plaintext passwords + MySQL credentials) and `https://github.com/baiitax/Pluck-Agro-ERP` (`docs/live-users-and-vercel.md`) remain **PUBLIC** as of `2026-11-29`. Must privatize repos, rotate all credentials, and scrub secrets before any live/staging integration.
2. **`P0-BLK-02` (`DEF-002`):** Live deployment `/api/health` returned HTTP 503 (paused DB) and Phase 5 code (`68302a6`) was pushed ahead of migrations `0074`–`0083`.
3. **`P0-BLK-03` (`DEF-003`):** `sessions_valid_after` is NOT enforced inside PostgreSQL RLS (`0` migrations inspect `auth.jwt()`), allowing revoked JWTs to query PostgREST directly until expiry.

## P1 — High Blockers (Must Be Resolved Before Dependent Phase Implementation)
1. **`P1-BLK-01` (`AD-01` / `DEF-023`):** Decide whether Phase 02+ refactors/extends `Pluck-Agro-ERP` (recommended) vs. starts a clean greenfield repo, and formally approve phase-numbering alignment.
2. **`P1-BLK-02` (`Q-03`–`Q-08`, `Q-13`, `DISC-01`–`DISC-10`):** Sign off canonical Stone Gum/Tsaki yield, Pending log stock inclusion, Raw stock approval gate, Waste accounting/pricing, Transfer unification, Balance Sheet policies, and 22 MT payload before locking Phase 02–11 SQL views & RPCs.
3. **`P1-BLK-03` (`Q-02`, `Q-09`, `Q-10`, `Q-11`):** Provide fresh live MySQL dump and classify `16` orphan `payment_records`, `5/5` zeroed `bank_instructions_logs`, `7` empty tables, and `8` missing PHP-referenced tables before Phase 12 migration.
4. **`P1-BLK-04` (`DEF-004`, `DEF-005`, `DEF-010`, `Q-14`):** Fix terminated-employee RLS bypass (`employment_status`), 5/7 unenforced RBAC scopes, insecure Supabase Auth settings, and approve 9-role RBAC hierarchy.
5. **`P1-BLK-05` (`DEF-006`, `DEF-007`, `DEF-008`, `DEF-009`):** Close dual-portal architecture gap, Pluck Agro core domain gap (`158/239` legacy features missing), Storage bucket gap (`0` buckets), and authenticated E2E / Phase 4–5 RLS test gap.
