# Session Invalidation Architecture Specification (`DEF-003` — P0)

## 1. Root Cause Confirmed in Actual Codebase
1. **`supabase/migrations/0009_security_functions.sql:7-25`:** `private.current_profile_id()` checks ONLY `p.id = auth.uid() AND p.is_active`. It ignores `p.sessions_valid_after` completely.
2. **`supabase/migrations/0029_account_session_revocation.sql:1-6`:** Explicitly admits revocation is checked only in application code (`resolveCurrentPrincipal()`).
3. **`services/auth/resolve-principal.ts:86-88`:** Compares `new Date(sessionUser.lastSignInAt) < new Date(profile.sessions_valid_after)`. Because Supabase Auth updates `auth.users.last_sign_in_at` globally whenever the user signs in on ANY device, **a new legitimate login immediately re-validates every older stolen JWT on other devices!**
4. **`services/accounts/manage-account.ts:462-505`:** `revokeAccountSessions()` updates `profiles.sessions_valid_after` only — it does NOT terminate GoTrue refresh tokens (`auth.admin.signOut`), allowing a stolen refresh token to mint brand-new JWTs with fresh `iat` timestamps!

## 2. Defensible Multi-Layer Remediation Design

### Layer 1 — Authoritative PostgreSQL RLS Gate (`private.is_active_principal()`)
Replace the active-user check in `private.current_profile_id()` (which backs `private.is_active_profile()`, `private.has_permission()`, `private.has_scoped_permission()`, and all `314+` RLS policies) so EVERY database query evaluates the **per-token immutable `iat` claim** directly from `auth.jwt()`:

```sql
-- Proposed Wave 1B SQL specification (NOT YET APPLIED):
-- 1. Extract token issue timestamp from JWT: to_timestamp(((auth.jwt() ->> 'iat')::bigint))
-- 2. Reject if JWT is missing 'iat' (fail closed).
-- 3. Reject if to_timestamp((auth.jwt() ->> 'iat')::bigint) < p.sessions_valid_after.
-- 4. Also reject if p.account_status <> 'active' OR NOT p.is_active.
-- 5. Also reject if linked employee has employment_status NOT IN ('active') (see DEF-004).
```

### Layer 2 — GoTrue Refresh-Token Termination (Eliminating Token Re-Minting)
Inside `services/accounts/manage-account.ts` (`revokeAccountSessions`, `updateAccountStatus` for `suspended`/`deactivated`/`locked`, and employee termination hook):
1. Stamp `profiles.sessions_valid_after = now()` (`sessions_revoked_at = now()`, `sessions_revoked_by = actor.user.id`).
2. **Immediately call Supabase Auth Admin Global Sign-Out** (`admin.auth.admin.signOut(jwtOrUserId, 'global')` — or when revoking another user by `userId` where SDK requires an active JWT, delete rows in `auth.sessions` / `auth.refresh_tokens` via a dedicated audited `SECURITY DEFINER` RPC on hosted Supabase OR upgrade `@supabase/supabase-js` & invoke GoTrue Admin `POST /auth/v1/admin/users/{id}/logout` with `scope=global`). *Wave 1B verification step: confirm exact GoTrue Admin logout endpoint behavior against real Supabase Auth in integration tests!*
3. **Why BOTH Layer 1 AND Layer 2 are mandatory:**
   - **Layer 2 (GoTrue logout)** kills all refresh tokens so the attacker CANNOT obtain a new JWT.
   - **Layer 1 (RLS `iat >= sessions_valid_after`)** immediately blocks the attacker's STILL-UNEXPIRED short-lived access JWT (up to 15–60 min TTL) on the very next PostgREST or Server Component query — closing the access-token window to **0 seconds**!

### Layer 3 — Next.js `resolveCurrentPrincipal()` Alignment
- Decode/inspect the **current session's own JWT `iat` claim** (from `session.access_token` after `supabase.auth.getUser()` verifies signature with GoTrue — NEVER trusting unverified client cookies and NEVER comparing `authUser.last_sign_in_at`!).
- Reject with `{ status: "unauthenticated", reason: "sessions_revoked" }` whenever `tokenIatMs < Date.parse(profile.sessions_valid_after)` and trigger `supabase.auth.signOut({ scope: "local" })` to clear stale browser cookies.

### Layer 4 — Token Refresh & Clock-Skew Edge Cases
- **Clock Skew Guard:** Set `sessions_valid_after = now() + interval '1 second'` (or `date_trunc('second', now()) + interval '1 second'`) because JWT `iat` has 1-second integer precision (`epoch` seconds); truncating without care could allow a token minted in the same second as revocation!
- **Legitimate Re-Login After Revocation:** When the user legitimately signs back in at `T + 5s`, GoTrue issues a fresh JWT with `iat = T + 5 >= sessions_valid_after`, while the attacker's old JWT still carries `iat = T - 600 < sessions_valid_after` and remains permanently rejected by BOTH RLS and Next.js!
