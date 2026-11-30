-- 0084 — Wave 1B Security, Session Invalidation, Employee Access, 7-Scope RBAC & Privileged MFA
--
-- Remediates:
--   DEF-003: Enforce JWT `iat >= profiles.sessions_valid_after` inside PostgreSQL RLS.
--   DEF-004: Enforce active `employees.employment_status` inside PostgreSQL RLS + termination cascade trigger.
--   DEF-010: Enforce all 7 verified RBAC permission scopes (GLOBAL, DEPARTMENT, OWN_RECORDS,
--            ASSIGNED_RECORDS, LOCATION, WAREHOUSE, ENTITY) with reusable SECURITY DEFINER helpers.
--   DEF-012: Distributed PostgreSQL rate-limit bucket table + atomic RPC.
--   AD-03:   Mandatory MFA (AAL2) for the 6 approved privileged system roles via `roles.requires_mfa`.

-- ---------------------------------------------------------------------------
-- 1. Privileged MFA attribute on public.roles (AD-03)
-- ---------------------------------------------------------------------------
alter table public.roles
  add column if not exists requires_mfa boolean not null default false;

comment on column public.roles.requires_mfa is
  'When true, holders of this role must authenticate with MFA (AAL2) before protected RLS access is permitted (AD-03).';

update public.roles
set requires_mfa = true
where code in (
  'super_administrator',
  'system_administrator',
  'managing_director',
  'general_manager',
  'finance_manager',
  'treasury_officer'
);

-- Prevent anyone from turning off requires_mfa on the 6 approved privileged system roles.
create or replace function private.protect_system_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' and old.is_system_role then
    raise exception 'System role % cannot be deleted; deactivate it instead', old.code
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.is_system_role and new.code <> old.code then
    raise exception 'The code of a system role cannot be changed'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE'
     and old.code in (
       'super_administrator',
       'system_administrator',
       'managing_director',
       'general_manager',
       'finance_manager',
       'treasury_officer'
     )
     and new.requires_mfa = false then
    raise exception 'MFA cannot be disabled on approved privileged role % (AD-03)', old.code
      using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. JWT claim extraction & MFA requirement helpers (DEF-003 & AD-03)
-- ---------------------------------------------------------------------------
create or replace function private.jwt_issued_at()
returns timestamptz
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when (auth.jwt() ->> 'iat') ~ '^[0-9]+$'
      then to_timestamp(((auth.jwt() ->> 'iat')::bigint))
    else null::timestamptz
  end;
$$;

create or replace function private.jwt_aal()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(nullif(auth.jwt() ->> 'aal', ''), 'aal1');
$$;

create or replace function private.user_requires_mfa(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r
      on r.id = ur.role_id
     and r.is_active
     and r.requires_mfa
    where ur.user_id = target_user_id
      and ur.is_active
      and (ur.expires_at is null or ur.expires_at > now())
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Hardened authoritative active-principal check (DEF-003, DEF-004, AD-03)
-- ---------------------------------------------------------------------------
-- Replaces private.current_profile_id() which backs private.is_active_profile(),
-- private.has_permission(), private.has_scoped_permission(), and all 314+ RLS policies.
create or replace function private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id
  from public.profiles p
  left join public.employees e on e.id = p.employee_id
  where p.id = auth.uid()
    and p.is_active = true
    and p.account_status = 'active'
    -- DEF-003: Reject JWTs missing `iat` or issued before `sessions_valid_after`.
    and private.jwt_issued_at() is not null
    and private.jwt_issued_at() >= p.sessions_valid_after
    -- DEF-004: Reject terminated, suspended, resigned, or retired employees at RLS layer.
    and (
      p.employee_id is null
      or (
        e.id is not null
        and e.employment_status not in ('terminated', 'suspended', 'resigned', 'retired')
      )
    )
    -- AD-03: Privileged roles must hold verified MFA assurance (aal2).
    and (
      not private.user_requires_mfa(p.id)
      or private.jwt_aal() = 'aal2'
    )
  limit 1;
$$;

create or replace function private.is_active_principal()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select private.current_profile_id() is not null;
$$;

create or replace function public.is_active_principal()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select private.is_active_principal();
$$;

-- Harden current_employee_id() to require full active principal verification.
create or replace function private.current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.employee_id
  from public.profiles p
  where p.id = private.current_profile_id()
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- 4. Automatic employee termination / suspension cascade trigger (DEF-004)
-- ---------------------------------------------------------------------------
create or replace function private.cascade_employee_termination()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile record;
  v_target_status text;
  v_revoke_at timestamptz := date_trunc('second', now()) + interval '1 second';
begin
  if new.employment_status is distinct from old.employment_status
     and new.employment_status in ('terminated', 'suspended', 'resigned', 'retired') then

    for v_profile in
      select id, account_status
      from public.profiles
      where employee_id = new.id
    loop
      -- Respect 0017 valid transition matrix (invited/pending_setup cannot jump to suspended).
      if new.employment_status = 'suspended' and v_profile.account_status = 'active' then
        v_target_status := 'suspended';
      elsif v_profile.account_status <> 'deactivated' then
        v_target_status := 'deactivated';
      else
        v_target_status := v_profile.account_status;
      end if;

      update public.profiles
      set account_status = v_target_status,
          status_reason = 'Automatic cascade: employee status changed to ' || new.employment_status,
          sessions_valid_after = greatest(coalesce(sessions_valid_after, 'epoch'::timestamptz), v_revoke_at),
          sessions_revoked_at = now()
      where id = v_profile.id;

      -- Deactivate active role assignments while preserving audit history rows.
      update public.user_roles
      set is_active = false
      where user_id = v_profile.id
        and is_active = true;

      insert into public.audit_logs (
        actor_user_id,
        module,
        event_category,
        severity,
        action,
        entity_type,
        entity_id,
        description,
        old_values,
        new_values
      ) values (
        auth.uid(),
        'employees',
        'employee_management',
        'warning',
        'employee.access_revoked',
        'employee',
        new.id,
        'Automatic access revocation triggered by employee status change to ' || new.employment_status,
        jsonb_build_object('employment_status', old.employment_status, 'account_status', v_profile.account_status),
        jsonb_build_object('employment_status', new.employment_status, 'account_status', v_target_status, 'sessions_valid_after', v_revoke_at)
      );
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists employees_cascade_termination on public.employees;
create trigger employees_cascade_termination
  after update of employment_status on public.employees
  for each row execute function private.cascade_employee_termination();

-- ---------------------------------------------------------------------------
-- 5. All 7 verified RBAC permission scopes enforcement (DEF-010)
-- ---------------------------------------------------------------------------
-- Explicit scope assignment table for LOCATION (site_id), WAREHOUSE (warehouse_id),
-- and ENTITY (entity_type + entity_id) scoped grants.
create table if not exists public.user_scope_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  scope_type text not null,
  site_id uuid references public.sites (id) on delete cascade,
  warehouse_id uuid references public.warehouses (id) on delete cascade,
  entity_type text,
  entity_id uuid,
  is_active boolean not null default true,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_scope_assignments_type_check
    check (scope_type in ('LOCATION', 'WAREHOUSE', 'ENTITY')),
  constraint user_scope_assignments_target_check
    check (
      (scope_type = 'LOCATION'  and site_id is not null and warehouse_id is null and entity_id is null)
      or (scope_type = 'WAREHOUSE' and warehouse_id is not null and site_id is null and entity_id is null)
      or (scope_type = 'ENTITY'    and entity_type is not null and length(btrim(entity_type)) > 0 and entity_id is not null and site_id is null and warehouse_id is null)
    )
);

create index if not exists user_scope_assignments_user_scope_idx
  on public.user_scope_assignments (user_id, scope_type) where is_active;
create index if not exists user_scope_assignments_site_idx
  on public.user_scope_assignments (site_id) where site_id is not null and is_active;
create index if not exists user_scope_assignments_wh_idx
  on public.user_scope_assignments (warehouse_id) where warehouse_id is not null and is_active;
create index if not exists user_scope_assignments_entity_idx
  on public.user_scope_assignments (entity_type, entity_id) where entity_id is not null and is_active;

alter table public.user_scope_assignments enable row level security;

drop policy if exists user_scope_assignments_select on public.user_scope_assignments;
create policy user_scope_assignments_select on public.user_scope_assignments
  for select to authenticated
  using (
    private.has_permission('access.assignments.view')
    or (private.is_active_principal() and user_id = auth.uid())
  );

drop policy if exists user_scope_assignments_manage on public.user_scope_assignments;
create policy user_scope_assignments_manage on public.user_scope_assignments
  for all to authenticated
  using (private.has_permission('access.assignments.manage'))
  with check (private.has_permission('access.assignments.manage') and user_id <> auth.uid());

-- Reusable helper: checks if caller holds `permission_code` at a specific `scope_type`.
create or replace function private.has_permission_with_scope(permission_code text, required_scope text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and exists (
      select 1
      from public.user_roles ur
      join public.roles r on r.id = ur.role_id and r.is_active
      join public.role_permissions rp on rp.role_id = r.id
      join public.permissions p on p.id = rp.permission_id
      where ur.user_id = auth.uid()
        and ur.is_active
        and (ur.expires_at is null or ur.expires_at > now())
        and p.code = permission_code
        and rp.scope_type = required_scope
    ),
    false
  );
$$;

-- Scope 3: OWN_RECORDS
create or replace function private.has_own_permission(
  permission_code text,
  owner_user_id uuid default null,
  owner_employee_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and (
      private.has_permission(permission_code)
      or (
        private.has_permission_with_scope(permission_code, 'OWN_RECORDS')
        and (
          (owner_user_id is not null and owner_user_id = auth.uid())
          or (owner_employee_id is not null and owner_employee_id = private.current_employee_id())
        )
      )
    ),
    false
  );
$$;

-- Scope 4: ASSIGNED_RECORDS (supports direct assignee OR active non-expired delegation)
create or replace function private.has_assigned_permission(
  permission_code text,
  assigned_employee_id uuid default null,
  assigned_user_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and (
      private.has_permission(permission_code)
      or (
        private.has_permission_with_scope(permission_code, 'ASSIGNED_RECORDS')
        and (
          (assigned_user_id is not null and assigned_user_id = auth.uid())
          or (assigned_employee_id is not null and assigned_employee_id = private.current_employee_id())
          or (
            assigned_employee_id is not null
            and exists (
              select 1
              from public.approval_delegations d
              where d.delegator_employee_id = assigned_employee_id
                and d.delegate_employee_id = private.current_employee_id()
                and d.status = 'approved'
                and current_date between d.effective_from and d.effective_until
            )
          )
        )
      )
    ),
    false
  );
$$;

-- Scope 5: LOCATION (site_id)
create or replace function private.has_location_permission(permission_code text, target_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and (
      private.has_permission(permission_code)
      or (
        target_site_id is not null
        and private.has_permission_with_scope(permission_code, 'LOCATION')
        and exists (
          select 1
          from public.user_scope_assignments usa
          where usa.user_id = auth.uid()
            and usa.is_active = true
            and usa.scope_type = 'LOCATION'
            and usa.site_id = target_site_id
        )
      )
    ),
    false
  );
$$;

-- Scope 6: WAREHOUSE (warehouse_id; also satisfied if caller has LOCATION scope on parent site)
create or replace function private.has_warehouse_permission(permission_code text, target_warehouse_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and (
      private.has_permission(permission_code)
      or (
        target_warehouse_id is not null
        and (
          (
            private.has_permission_with_scope(permission_code, 'WAREHOUSE')
            and exists (
              select 1
              from public.user_scope_assignments usa
              where usa.user_id = auth.uid()
                and usa.is_active = true
                and usa.scope_type = 'WAREHOUSE'
                and usa.warehouse_id = target_warehouse_id
            )
          )
          or (
            private.has_permission_with_scope(permission_code, 'LOCATION')
            and exists (
              select 1
              from public.warehouses w
              join public.user_scope_assignments usa
                on usa.site_id = w.site_id
               and usa.user_id = auth.uid()
               and usa.is_active = true
               and usa.scope_type = 'LOCATION'
              where w.id = target_warehouse_id
            )
          )
        )
      )
    ),
    false
  );
$$;

-- Scope 7: ENTITY (entity_type + entity_id)
create or replace function private.has_entity_permission(
  permission_code text,
  target_entity_type text,
  target_entity_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and (
      private.has_permission(permission_code)
      or (
        target_entity_type is not null
        and target_entity_id is not null
        and private.has_permission_with_scope(permission_code, 'ENTITY')
        and exists (
          select 1
          from public.user_scope_assignments usa
          where usa.user_id = auth.uid()
            and usa.is_active = true
            and usa.scope_type = 'ENTITY'
            and usa.entity_type = target_entity_type
            and usa.entity_id = target_entity_id
        )
      )
    ),
    false
  );
$$;

-- Upgrade key existing RLS policies to enforce DEPARTMENT, OWN_RECORDS, ASSIGNED_RECORDS,
-- LOCATION, WAREHOUSE, and ENTITY scopes without weakening GLOBAL access.

-- Employees: GLOBAL OR DEPARTMENT OR OWN_RECORDS OR self
drop policy if exists employees_select on public.employees;
create policy employees_select on public.employees
  for select to authenticated
  using (
    private.has_scoped_permission('employees.employee.view', department_id)
    or private.has_own_permission('employees.employee.view', null, id)
    or (private.is_active_principal() and id = private.current_employee_id())
  );

-- Sites: GLOBAL OR LOCATION
drop policy if exists sites_select on public.sites;
create policy sites_select on public.sites
  for select to authenticated
  using (
    private.has_location_permission('master_data.sites.view', id)
  );

-- Warehouses: GLOBAL OR WAREHOUSE OR LOCATION
drop policy if exists warehouses_select on public.warehouses;
create policy warehouses_select on public.warehouses
  for select to authenticated
  using (
    private.has_warehouse_permission('master_data.warehouses.view', id)
    or private.has_location_permission('master_data.warehouses.view', site_id)
  );

-- Inventory lots: GLOBAL OR WAREHOUSE OR LOCATION (via warehouse.site_id)
drop policy if exists inventory_lots_select on public.inventory_lots;
create policy inventory_lots_select on public.inventory_lots
  for select to authenticated
  using (
    private.has_warehouse_permission('inventory.lot.view', warehouse_id)
  );

-- Inventory movements: GLOBAL OR WAREHOUSE
drop policy if exists inventory_movements_select on public.inventory_movements;
create policy inventory_movements_select on public.inventory_movements
  for select to authenticated
  using (
    private.has_warehouse_permission('inventory.movement.view', warehouse_id)
  );

-- Purchase requisitions: GLOBAL OR DEPARTMENT OR OWN_RECORDS
drop policy if exists purchase_requisitions_select on public.purchase_requisitions;
create policy purchase_requisitions_select on public.purchase_requisitions
  for select to authenticated
  using (
    private.has_scoped_permission('procurement.requisition.view', department_id)
    or private.has_own_permission('procurement.requisition.view', created_by, requesting_employee_id)
    or (private.is_active_principal() and (created_by = auth.uid() or requesting_employee_id = private.current_employee_id()))
  );

-- Quality inspections: GLOBAL OR ASSIGNED_RECORDS (inspected_by) OR OWN_RECORDS (created_by)
drop policy if exists quality_inspections_select on public.quality_inspections;
create policy quality_inspections_select on public.quality_inspections
  for select to authenticated
  using (
    private.has_permission('quality.inspection.view')
    or private.has_assigned_permission('quality.inspection.view', null, inspected_by)
    or private.has_own_permission('quality.inspection.view', created_by, null)
  );

-- Quality NCRs: GLOBAL OR ASSIGNED_RECORDS (detected_by) OR OWN_RECORDS (created_by)
drop policy if exists quality_ncrs_select on public.quality_ncrs;
create policy quality_ncrs_select on public.quality_ncrs
  for select to authenticated
  using (
    private.has_permission('quality.ncr.view')
    or private.has_assigned_permission('quality.ncr.view', null, detected_by)
    or private.has_own_permission('quality.ncr.view', created_by, null)
  );

-- ---------------------------------------------------------------------------
-- 6. Distributed PostgreSQL Rate-Limit Store (DEF-012)
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limit_buckets (
  bucket_key text primary key,
  attempt_count integer not null default 1 check (attempt_count >= 0),
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.rate_limit_buckets enable row level security;
-- Default-deny for anon and authenticated; accessed exclusively via service_role RPC.

create or replace function private.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_row public.rate_limit_buckets%rowtype;
begin
  if p_key is null or length(btrim(p_key)) = 0 then
    raise exception 'Rate limit key is required' using errcode = '22023';
  end if;

  insert into public.rate_limit_buckets (bucket_key, attempt_count, reset_at, updated_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_seconds), v_now)
  on conflict (bucket_key) do update
    set attempt_count = case
          when public.rate_limit_buckets.reset_at <= v_now then 1
          else public.rate_limit_buckets.attempt_count + 1
        end,
        reset_at = case
          when public.rate_limit_buckets.reset_at <= v_now
            then v_now + make_interval(secs => p_window_seconds)
          else public.rate_limit_buckets.reset_at
        end,
        updated_at = v_now
  returning * into v_row;

  if v_row.attempt_count > p_limit then
    return query select false, greatest(1, ceil(extract(epoch from (v_row.reset_at - v_now)))::integer);
  else
    return query select true, 0;
  end if;
end;
$$;

create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, retry_after_seconds integer)
language sql
security definer
set search_path = public, pg_temp
as $$
  select * from private.check_rate_limit(p_key, p_limit, p_window_seconds);
$$;

-- ---------------------------------------------------------------------------
-- 7. Strict EXECUTE privilege lockdown across all new functions
-- ---------------------------------------------------------------------------
revoke all on function private.jwt_issued_at() from public;
revoke all on function private.jwt_aal() from public;
revoke all on function private.user_requires_mfa(uuid) from public;
revoke all on function private.is_active_principal() from public;
revoke all on function public.is_active_principal() from public;
revoke all on function private.cascade_employee_termination() from public;
revoke all on function private.has_permission_with_scope(text, text) from public;
revoke all on function private.has_own_permission(text, uuid, uuid) from public;
revoke all on function private.has_assigned_permission(text, uuid, uuid) from public;
revoke all on function private.has_location_permission(text, uuid) from public;
revoke all on function private.has_warehouse_permission(text, uuid) from public;
revoke all on function private.has_entity_permission(text, text, uuid) from public;
revoke all on function private.check_rate_limit(text, integer, integer) from public;
revoke all on function public.check_rate_limit(text, integer, integer) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function private.jwt_issued_at() to authenticated';
    execute 'grant execute on function private.jwt_aal() to authenticated';
    execute 'grant execute on function private.user_requires_mfa(uuid) to authenticated';
    execute 'grant execute on function private.is_active_principal() to authenticated';
    execute 'grant execute on function public.is_active_principal() to authenticated';
    execute 'grant execute on function private.has_permission_with_scope(text, text) to authenticated';
    execute 'grant execute on function private.has_own_permission(text, uuid, uuid) to authenticated';
    execute 'grant execute on function private.has_assigned_permission(text, uuid, uuid) to authenticated';
    execute 'grant execute on function private.has_location_permission(text, uuid) to authenticated';
    execute 'grant execute on function private.has_warehouse_permission(text, uuid) to authenticated';
    execute 'grant execute on function private.has_entity_permission(text, text, uuid) to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function private.check_rate_limit(text, integer, integer) to service_role';
    execute 'grant execute on function public.check_rate_limit(text, integer, integer) to service_role';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Global SECURITY DEFINER privilege hardening (DEF-012 / 137-function audit)
--    Revoke default PUBLIC and anon EXECUTE on EVERY SECURITY DEFINER function
--    in `public` and `private`, preserving explicit `authenticated`/`service_role`
--    grants on legitimate RPCs and RLS helpers.
-- ---------------------------------------------------------------------------
do $$
declare
  v_fn record;
  v_sig text;
begin
  for v_fn in
    select
      n.nspname as schema_name,
      p.proname as func_name,
      pg_get_function_identity_arguments(p.oid) as args,
      t.typname as ret_type
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_type t on t.oid = p.prorettype
    where p.prosecdef = true
      and n.nspname in ('public', 'private')
  loop
    v_sig := format('%I.%I(%s)', v_fn.schema_name, v_fn.func_name, v_fn.args);
    execute format('revoke all on function %s from public', v_sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon', v_sig);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', v_sig);
    end if;
    -- Preserve authenticated execute on non-trigger public RPCs (except rate limiter)
    -- and private RLS/helper functions that authenticated policies invoke.
    if exists (select 1 from pg_roles where rolname = 'authenticated')
       and v_fn.ret_type <> 'trigger'
       and not (v_fn.schema_name = 'public' and v_fn.func_name = 'check_rate_limit')
       and not (v_fn.schema_name = 'private' and v_fn.func_name in ('check_rate_limit', 'install_master_triggers', 'install_procurement_triggers')) then
      execute format('grant execute on function %s to authenticated', v_sig);
    end if;
  end loop;
end;
$$;

-- Explicit table ACL for user_scope_assignments (authenticated enters RLS; anon denied)
revoke all on table public.user_scope_assignments from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.user_scope_assignments from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select, insert, update, delete on table public.user_scope_assignments to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on table public.user_scope_assignments to service_role';
  end if;
end;
$$;
