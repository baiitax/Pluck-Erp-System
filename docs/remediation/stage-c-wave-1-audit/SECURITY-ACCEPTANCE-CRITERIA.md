# Workstream A — Security Acceptance Criteria (Wave 1B Exit Gate)

Wave 1B CANNOT be marked `COMPLETE` until **100%** of the following verifiable gates pass with recorded command output:

| Gate ID | Defect / Policy | Measurable Pass Criterion | Required Evidence |
|---|---|---|---|
| `SEC-AC-01` | `DEF-003` | Old JWT (`iat < sessions_valid_after`) is rejected by PostgreSQL RLS **AND** remains rejected after user signs in again on a second session; GoTrue refresh token cannot mint a new JWT after revocation. | PGlite RLS test + Real Supabase GoTrue revocation test |
| `SEC-AC-02` | `DEF-004` | Updating `employees.employment_status` to `terminated`/`suspended`/`resigned`/`retired` triggers immediate RLS denial, profile deactivation, role deactivation, and session revocation while preserving all historical audit/record FKs. | PGlite trigger/RLS test + Real Supabase E2E test |
| `SEC-AC-03` | `DEF-010` | All 7 verified `role_permissions.scope_type` values (`GLOBAL`, `DEPARTMENT`, `OWN_RECORDS`, `ASSIGNED_RECORDS`, `LOCATION`, `WAREHOUSE`, `ENTITY`) have working RLS helpers (or explicit documented enforcement bounds) with passing positive AND negative PGlite tests across Phases 0–5 tables. | PGlite `rls.test.ts` + `phase4-5-rls.test.ts` output |
| `SEC-AC-04` | `AD-03` | Every role with `requires_mfa = true` (`6` privileged roles) is forced through TOTP enrollment/AAL2 verification AND blocked at PostgreSQL RLS when presenting an `aal1` JWT. | Real Supabase MFA Playwright E2E + PGlite `aal1` RLS rejection test |
| `SEC-AC-05` | `DEF-005` | Production-aligned Auth config checklist verified against local `supabase/config.toml` (`enable_signup=false`, `min_password_length=12`, HIBP, TOTP); hosted Supabase config scheduled post-`Q-01`. | `supabase/config.toml` diff + Owner cloud handoff checklist |
| `SEC-AC-06` | `DEF-011` | HTTP responses include strict `Content-Security-Policy` (`frame-ancestors 'none'`) and `Strict-Transport-Security` (in HTTPS/prod) alongside existing headers; `proxy.ts` fails closed (`503`) if env missing in production. | Automated header assertion test on `next start` |
| `SEC-AC-07` | `DEF-012` | Login/password-reset rate limiting persists across server restarts/instances via PostgreSQL RPC (no in-memory `Map`) and ignores spoofed `X-Forwarded-For` chains. | Unit + DB concurrency rate-limit test |
| `SEC-AC-08` | `DEF-018` | `100%` of services in `services/` (including all 6 previously unguarded Phase 0/1 read services) invoke `requirePermission()` internally and throw `ForbiddenError` for unauthorized callers. | Automated static check + service unit tests |
| `SEC-AC-09` | `SECURITY DEFINER` Audit | `100%` of `SECURITY DEFINER` functions in `public`/`private` define `SET search_path` and revoke `PUBLIC` execute. | Automated `pg_proc` catalog assertion test in PGlite |
