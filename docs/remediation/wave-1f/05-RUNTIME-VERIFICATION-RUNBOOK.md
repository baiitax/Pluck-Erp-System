# Wave 1F — Local Runtime Verification Runbook (Tracks B, C & D)

**Purpose:** Step-by-step commands to execute the three remaining external-runtime verification tracks on any Docker + Chromium local workstation against a disposable local Supabase stack.

> **SAFETY GUARANTEE:** Every script below hard-aborts if `NEXT_PUBLIC_SUPABASE_URL` does not resolve strictly to `127.0.0.1`, `localhost`, or `::1`. Never point these scripts at hosted Supabase, staging, or production.

---

## Prerequisites

- Docker Desktop / Docker Engine running locally
- Supabase CLI (`supabase --version`)
- Node.js `v20+` and `npm ci` in `/home/user/pluck-agro-erp`
- Playwright Chromium browser (`npx playwright install chromium`)

---

## Step 1 — Start Disposable Local Supabase & Apply `0001`–`0088`

```bash
cd /home/user/pluck-agro-erp
supabase start
supabase db reset
```

Capture the **local** output values from `supabase status` (never hosted keys) and export them into your local shell:

```bash
export NEXT_PUBLIC_APP_URL="http://127.0.0.1:3000"
export NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="<local-supabase-anon-key>"
export SUPABASE_SERVICE_ROLE_KEY="<local-supabase-service-role-key>"
```

---

## Step 2 — Execute Track B: Real Local GoTrue TOTP, AAL2 & Refresh-Token Revocation

```bash
node scripts/wave1f/verify-gotrue-mfa.mjs
```

Expected output: `TRACK_B_LOCAL_GOTRUE_MFA: PASS`  
Verifies:
- AAL1 privileged user resolves `requires_mfa = true` (`W1E-002`) while operational tables (`departments`) remain blocked (`AD-03`).
- Real GoTrue TOTP enrollment, challenge, verification, and `aal2` issuance.
- Real refresh-token termination via `public.admin_revoke_user_sessions` (`W1E-005`), proving a revoked refresh token cannot mint a new access token.
- Automatic cleanup of disposable user/profile/role rows.

---

## Step 3 — Execute Track C: Real Local Supabase Storage HTTP Binary Upload, Signed Download & Expiry

```bash
node scripts/wave1f/verify-storage-runtime.mjs
```

Expected output: `TRACK_C_LOCAL_STORAGE_RUNTIME: PASS`  
Verifies:
- All 4 private buckets exist (`export-trade-docs`, `operational-docs`, `financial-docs`, `staff-records`) with `public = false`.
- Anonymous upload rejected.
- Authorized `logistics_officer` binary PDF upload to `operational-docs` succeeds; cross-bucket upload to `financial-docs` rejected.
- Short-lived signed URL download matches SHA-256 byte-for-byte, and returns non-200 after expiry.
- Automatic cleanup of disposable storage object & user.

---

## Step 4 — Execute Track D: Authenticated Playwright Dual-Portal E2E

Terminal 1 (start local Next.js app against local Supabase):
```bash
npm run dev
```

Terminal 2 (run Wave 1F Playwright spec with disposable local credentials):
```bash
WAVE1F_LOCAL_E2E=1 \
W1F_MGMT_EMAIL="<disposable-local-mgmt-user>" \
W1F_MGMT_PASSWORD="<disposable-local-password>" \
npx playwright test tests/e2e/wave1f-dual-portal.spec.ts
```

Verifies unauthenticated `/management` & `/operations` redirects, theme bootstrap without console/hydration errors, Cmd/Ctrl+K global search modal, live `/notifications`, and desktop/tablet/mobile zero-overflow layouts.
