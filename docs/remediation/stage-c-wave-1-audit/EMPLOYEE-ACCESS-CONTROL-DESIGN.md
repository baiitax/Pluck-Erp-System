# Employee Lifecycle & Termination Access Control Design (`DEF-004` — P1)

## 1. Root Cause Confirmed in Actual Codebase
- `supabase/migrations/0002_create_employees.sql` defines `employees.employment_status` (`active`, `suspended`, `terminated`, `on_leave`; extended by `0016_organization_structure.sql` with `resigned`, `retired`).
- `services/auth/resolve-principal.ts:109-112` blocks `terminated`, `suspended`, `resigned`, and `retired` employees in Next.js, **HOWEVER** `0009_security_functions.sql:7-18` (`private.current_profile_id()`) NEVER queries `public.employees`.
- Additionally, transitioning `employees.employment_status` to `terminated`/`suspended`/`resigned`/`retired` does NOT automatically stamp `profiles.sessions_valid_after`, deactivate `profiles.account_status`, or terminate GoTrue refresh tokens!

## 2. Enforced Multi-Layer Termination Design
| Dimension | Required Wave 1B Behavior |
|---|---|
| **PostgreSQL RLS (`private.current_profile_id()`)** | `LEFT JOIN public.employees e ON e.id = p.employee_id` and enforce: `p.is_active = true AND p.account_status = 'active' AND (p.employee_id IS NULL OR e.employment_status = 'active')`. *(Policy note: confirm whether `on_leave` blocks ERP login or requires explicit HR toggle; default fail-closed to `'active'` only unless owner approves `on_leave` read-only self-service.)* |
| **Automatic DB Trigger Cascade (`employees` → `profiles`)** | Add `AFTER UPDATE OF employment_status ON public.employees` trigger: when `new.employment_status IN ('terminated', 'suspended', 'resigned', 'retired')`, atomically set linked `profiles.account_status = CASE WHEN new.employment_status = 'suspended' THEN 'suspended' ELSE 'deactivated' END`, `profiles.sessions_valid_after = now() + interval '1 second'`, and deactivate active `user_roles` (`is_active = false`, preserving historical rows for audit!). |
| **GoTrue Session Termination** | `services/employees/manage-employee.ts` invokes the same GoTrue global sign-out routine as `revokeAccountSessions()` whenever `employment_status` leaves `'active'`, plus records an `employee.access_revoked` event in `audit_logs`. |
| **Historical Data Ownership Preservation** | **NEVER delete or nullify** `created_by`, `approved_by`, `employee_id`, `user_id`, or `audit_logs` references belonging to a terminated employee. All historical approvals, dispatches, production logs, and bank instructions remain intact and auditable via `ON DELETE RESTRICT` FKs. |
| **Non-Employee System / Break-Glass Accounts** | Only explicitly flagged `super_administrator` break-glass or external `auditor` accounts may have `profiles.employee_id IS NULL` — gated by `access.accounts.invite`, mandatory MFA (`AD-03`), and quarterly `access_review_records`. |
| **Re-Hire / Re-Activation Safeguard** | Moving an employee back to `'active'` NEVER silently restores old roles or reactivates the login account; an administrator with `access.accounts.activate` + `access.assignments.manage` must explicitly reactivate the profile and re-assign roles with SoD & audit logging. |
