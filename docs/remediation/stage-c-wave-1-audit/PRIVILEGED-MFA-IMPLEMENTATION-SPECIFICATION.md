# Privileged User MFA & Supabase Auth Specification (`AD-03` APPROVED + `DEF-005`)

**Approved Policy (`AD-03`):** MFA is mandatory for privileged users. *(Design specification ONLY — zero auth/code changes executed during Stage C.)*

## 1. Authoritative Privileged Role Cohort (Mapped Directly to Actual `0026_seed_phase_1_roles.sql` — Zero Invented Roles)
Based on the **16 existing system roles** verified in `supabase/migrations/0026_seed_phase_1_roles.sql` (without altering the existing role model; final role-catalog alignment remains gated on `Q-14`):

| Role Code (`0026_seed_phase_1_roles.sql`) | Category | Privileged MFA (`AD-03`) | Rationale |
|---|---|---|---|
| `super_administrator` | `system` | **MANDATORY (AAL2)** | Unrestricted system & business privileges |
| `system_administrator` | `system` | **MANDATORY (AAL2)** | Manages users, roles, permissions, system configuration & audit |
| `managing_director` | `executive` | **MANDATORY (AAL2)** | Final executive & financial approval authority |
| `general_manager` | `executive` | **MANDATORY (AAL2)** | Cross-functional management & high-value approval authority |
| `finance_manager` | `finance` | **MANDATORY (AAL2)** | Accounting posting, payables, and financial approvals |
| `treasury_officer` | `finance` | **MANDATORY (AAL2)** | Bank accounts, payment instructions, bank letters & FX rates |
| All other 10 roles (`management_officer`, `procurement_officer`, `storekeeper`, `factory_operator`, `factory_supervisor`, `quality_control_officer`, `sales_officer`, `logistics_officer`, `finance_officer`, `auditor`) | `executive`/`operations`/`commercial`/`finance`/`assurance` | **RECOMMENDED (Optional Enrollment; Configurable via `roles.requires_mfa`)** | Non-privileged / maker-only roles; extensible cleanly via boolean `roles.requires_mfa` column so any custom privileged role or future `Q-14` policy update requires zero code change! |

## 2. Authentication Assurance Level (AAL2) & Enforcement Mechanics
1. **Enrollment Flow (`/auth/mfa-setup` & `/auth/mfa-verify`):**
   - On sign-in, if `principal` holds ANY role with `requires_mfa = true`:
     - If user has `0` verified TOTP factors (`supabase.auth.mfa.listFactors()`): force redirect to `/auth/mfa-setup` (QR code + manual secret + 6-digit verification challenge) before ANY `/management/**` or `/operations/**` page renders.
     - If user has verified TOTP factor(s) but current JWT has `aal = 'aal1'` (`supabase.auth.mfa.getAuthenticatorAssuranceLevel()`): force redirect to `/auth/mfa-verify` until upgraded to **`aal = 'aal2'`**.
2. **PostgreSQL RLS Defense-in-Depth (`auth.jwt() ->> 'aal'`):**
   - Extend `private.is_active_principal()` so that when the caller holds ANY active role with `roles.requires_mfa = true`, **PostgreSQL RLS itself rejects queries unless `coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'`**!
   - Result: Even if an attacker obtains a privileged password and calls PostgREST directly with an `aal1` JWT, PostgreSQL denies 100% of data access!
3. **Step-Up Re-Verification for Ultra-Sensitive Operations:**
   - Require recent TOTP verification (`<= 15 minutes` or explicit TOTP prompt) for: Role/Permission grants (`access.permissions.manage`), Super Admin provisioning, Bank Instruction approvals, Approval Limit changes, and Session Revocation of another administrator.
4. **Recovery & Anti-Lockout Safeguards:**
   - No self-service MFA disable for `requires_mfa = true` roles.
   - Lost authenticator recovery requires a **second active `super_administrator` (or dual-approval `managing_director` + `system_administrator`)** executing an audited `resetUserMfaFactors` action (invoking GoTrue Admin factor deletion + global sign-out + mandatory re-enrollment on next login + `audit_logs` severity `CRITICAL` alert).
   - Maintain a documented break-glass recovery runbook (`Phase 15`) with at least `2` enrolled `super_administrator` accounts.

## 3. Production-Aligned Supabase Auth Configuration Specification (`DEF-005`)
*Applies to hosted Supabase ONLY after `Q-01` containment & explicit cloud authorization:*
- `disable_signup`: **`true`** (invite-only provisioning via `EmployeeService` — fixes open self-signup on `popvxafflgoxraybxxqj`).
- `password_min_length`: **`12`** (replaces insecure `6`).
- `password_required_characters`: **`lower_upper_letters_digits_symbols`**.
- `security_hibp_enabled` (Leaked Password Protection): **`true`** (replaces `false`).
- `mfa_totp_enroll_enabled` & `mfa_totp_verify_enabled`: **`true`**; `mfa_max_enrolled_factors`: `5`.
- `jwt_exp`: **`900`–`1800` seconds** (15–30 min short-lived JWTs paired with refresh rotation `refresh_token_rotation_enabled: true`).
- `site_url` & `uri_allow_list`: Production/Staging HTTPS domains ONLY (`localhost` removed from production).
