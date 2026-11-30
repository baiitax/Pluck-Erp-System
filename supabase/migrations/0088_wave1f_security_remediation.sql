-- 0088 — Wave 1F Security Remediation (W1E-001, W1E-002, W1E-003, W1E-004, W1E-005, W1E-007, W1E-009, W1E-011)
--
-- Additive remediation migration preserving 0001..0087 untouched.
-- Strictly scoped to verified Wave 1E security findings; zero disputed business formulas.

-- ---------------------------------------------------------------------------
-- 1. W1E-001 (P0): Revoke `authenticated` EXECUTE from internal private.*
--    mutation / seeding / notification / maintenance SECURITY DEFINER functions.
-- ---------------------------------------------------------------------------
do $$
declare
  v_sig text;
begin
  foreach v_sig in array array[
    'private.seed_role_permissions(text, text[])',
    'private.notify_permission_holders(text, text, text, text, text, text, uuid, text, text)',
    'private.recalculate_production_batch_totals(uuid)'
  ] loop
    if to_regprocedure(v_sig) is not null then
      execute format('revoke all on function %s from public', v_sig);
      if exists (select 1 from pg_roles where rolname = 'anon') then
        execute format('revoke all on function %s from anon', v_sig);
      end if;
      if exists (select 1 from pg_roles where rolname = 'authenticated') then
        execute format('revoke all on function %s from authenticated', v_sig);
      end if;
      if exists (select 1 from pg_roles where rolname = 'service_role') then
        execute format('grant execute on function %s to service_role', v_sig);
      end if;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. W1E-002 (P1): Pre-MFA active session helper so AAL1 privileged users
--    can resolve ONLY their own assigned role(s) (`requires_mfa`) for MFA
--    redirect, while ALL operational/ERP data remains locked behind AAL2.
-- ---------------------------------------------------------------------------
create or replace function private.is_active_pre_mfa_session()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    left join public.employees e on e.id = p.employee_id
    where p.id = auth.uid()
      and p.is_active = true
      and p.account_status = 'active'
      and private.jwt_issued_at() is not null
      and private.jwt_issued_at() >= p.sessions_valid_after
      and (
        p.employee_id is null
        or (
          e.id is not null
          and e.employment_status not in ('terminated', 'suspended', 'resigned', 'retired')
        )
      )
  );
$$;

revoke all on function private.is_active_pre_mfa_session() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function private.is_active_pre_mfa_session() from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function private.is_active_pre_mfa_session() to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function private.is_active_pre_mfa_session() to service_role';
  end if;
end;
$$;

-- Allow AAL1 privileged users (with valid non-revoked, non-terminated session) to read
-- ONLY their own active role row(s) so resolveCurrentPrincipal() detects requires_mfa = true.
drop policy if exists roles_select on public.roles;
create policy roles_select on public.roles
  for select to authenticated
  using (
    private.is_active_profile()
    or (
      private.is_active_pre_mfa_session()
      and exists (
        select 1
        from public.user_roles ur
        where ur.user_id = auth.uid()
          and ur.role_id = public.roles.id
          and ur.is_active = true
          and (ur.expires_at is null or ur.expires_at > now())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. W1E-003 (P1): Eliminate raw `auth.uid()` bypasses on self-service policies
--    so terminated employees and revoked sessions cannot read/update notifications,
--    profiles, user_roles, account_activity, or approval_limits.
-- ---------------------------------------------------------------------------
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (private.is_active_principal() and recipient_profile_id = auth.uid());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (private.is_active_principal() and recipient_profile_id = auth.uid())
  with check (private.is_active_principal() and recipient_profile_id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (private.is_active_principal() and id = auth.uid())
  with check (private.is_active_principal() and id = auth.uid());

drop policy if exists account_activity_select on public.account_activity;
create policy account_activity_select on public.account_activity
  for select to authenticated
  using (
    (private.is_active_principal() and user_id = auth.uid())
    or private.has_permission('access.accounts.view')
  );

drop policy if exists approval_limits_select on public.approval_limits;
create policy approval_limits_select on public.approval_limits
  for select to authenticated
  using (
    (private.is_active_principal() and user_id = auth.uid())
    or private.has_permission('access.assignments.manage')
  );

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
  for select to authenticated
  using (
    (private.is_active_pre_mfa_session() and user_id = auth.uid())
    or private.has_permission('access.assignments.view')
  );

-- ---------------------------------------------------------------------------
-- 4. W1E-011 (P2): Permit `access.accounts.revoke` holders to update ONLY
--    session revocation columns on `public.profiles` (without unlocking lifecycle fields).
-- ---------------------------------------------------------------------------
drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (
    private.has_permission('access.accounts.activate')
    or private.has_permission('access.accounts.suspend')
    or private.has_permission('access.accounts.deactivate')
    or private.has_permission('access.accounts.revoke')
    or private.has_permission('access.assignments.manage')
  )
  with check (
    private.has_permission('access.accounts.activate')
    or private.has_permission('access.accounts.suspend')
    or private.has_permission('access.accounts.deactivate')
    or private.has_permission('access.accounts.revoke')
    or private.has_permission('access.assignments.manage')
  );

create or replace function private.guard_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_can_manage_lifecycle boolean;
  v_can_revoke_sessions boolean;
begin
  if auth.uid() is not null then
    v_can_manage_lifecycle :=
      private.has_permission('access.assignments.manage')
      or private.has_permission('access.accounts.activate')
      or private.has_permission('access.accounts.suspend')
      or private.has_permission('access.accounts.deactivate');
    v_can_revoke_sessions :=
      v_can_manage_lifecycle
      or private.has_permission('access.accounts.revoke');

    if not v_can_manage_lifecycle then
      new.employee_id := old.employee_id;
      new.is_active := old.is_active;
      new.account_status := old.account_status;
      new.last_login_at := old.last_login_at;
    end if;

    if not v_can_revoke_sessions then
      new.sessions_valid_after := old.sessions_valid_after;
      new.sessions_revoked_at := old.sessions_revoked_at;
      new.sessions_revoked_by := old.sessions_revoked_by;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. W1E-004 (P2): Harden public.procurement_notify_approvers() against
--    unauthorized notification spoofing.
-- ---------------------------------------------------------------------------
create or replace function public.procurement_notify_approvers(
  p_permission text,
  p_title text,
  p_body text,
  p_entity_type text,
  p_entity_id uuid,
  p_href text
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not private.is_active_principal() then
    raise exception 'Active authenticated principal required to notify procurement approvers'
      using errcode = '42501';
  end if;

  if p_permission is null or p_permission not like 'procurement.%' then
    raise exception 'procurement_notify_approvers may only target procurement.* permissions'
      using errcode = '42501';
  end if;

  if not private.has_any_permission(array[
    'procurement.requisition.create',
    'procurement.requisition.submit',
    'procurement.requisition.approve',
    'procurement.quotation.create',
    'procurement.quotation.select',
    'procurement.purchase_order.create',
    'procurement.purchase_order.submit',
    'procurement.purchase_order.approve',
    'procurement.goods_receipt.create',
    'procurement.goods_receipt.submit',
    'procurement.goods_receipt.post',
    'procurement.advance.create',
    'procurement.advance.approve'
  ]) then
    raise exception 'Insufficient procurement workflow permission to notify approvers'
      using errcode = '42501';
  end if;

  return private.notify_permission_holders(
    p_permission,
    'procurement',
    'procurement.' || coalesce(nullif(btrim(p_entity_type), ''), 'workflow') || '.submitted',
    p_title,
    p_body,
    p_entity_type,
    p_entity_id,
    p_href,
    'info'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. W1E-005 (P1 DB Helper): service_role-only GoTrue refresh-token & session
--    termination RPC so revokeAccountSessions() actually invalidates refresh tokens.
-- ---------------------------------------------------------------------------
create or replace function private.revoke_auth_sessions_for_user(p_user_id uuid)
returns table (deleted_sessions integer, deleted_refresh_tokens integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sessions integer := 0;
  v_tokens integer := 0;
begin
  if p_user_id is null then
    raise exception 'Target user_id is required' using errcode = '22023';
  end if;

  if to_regclass('auth.refresh_tokens') is not null then
    execute 'delete from auth.refresh_tokens where user_id = $1::text' using p_user_id;
    get diagnostics v_tokens = row_count;
  end if;

  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using p_user_id;
    get diagnostics v_sessions = row_count;
  end if;

  return query select v_sessions, v_tokens;
end;
$$;

create or replace function public.admin_revoke_user_sessions(p_user_id uuid)
returns table (deleted_sessions integer, deleted_refresh_tokens integer)
language sql
security definer
set search_path = public, pg_temp
as $$
  select * from private.revoke_auth_sessions_for_user(p_user_id);
$$;

revoke all on function private.revoke_auth_sessions_for_user(uuid) from public;
revoke all on function public.admin_revoke_user_sessions(uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function private.revoke_auth_sessions_for_user(uuid) from anon';
    execute 'revoke all on function public.admin_revoke_user_sessions(uuid) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on function private.revoke_auth_sessions_for_user(uuid) from authenticated';
    execute 'revoke all on function public.admin_revoke_user_sessions(uuid) from authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function private.revoke_auth_sessions_for_user(uuid) to service_role';
    execute 'grant execute on function public.admin_revoke_user_sessions(uuid) to service_role';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. W1E-007 (P2): Extend 7-Scope RBAC Enforcement to Write Policies &
--    Remaining Operational Tables (without weakening GLOBAL access).
-- ---------------------------------------------------------------------------

-- inventory_lots: WAREHOUSE / LOCATION scoped INSERT & UPDATE
drop policy if exists inventory_lots_insert on public.inventory_lots;
create policy inventory_lots_insert on public.inventory_lots
  for insert to authenticated
  with check (
    private.has_warehouse_permission('inventory.stock.manage', warehouse_id)
    or private.has_warehouse_permission('inventory.lot.create', warehouse_id)
  );

drop policy if exists inventory_lots_update on public.inventory_lots;
create policy inventory_lots_update on public.inventory_lots
  for update to authenticated
  using (private.has_warehouse_permission('inventory.stock.manage', warehouse_id))
  with check (private.has_warehouse_permission('inventory.stock.manage', warehouse_id));

-- inventory_movements: WAREHOUSE / LOCATION scoped INSERT
drop policy if exists inventory_movements_insert on public.inventory_movements;
create policy inventory_movements_insert on public.inventory_movements
  for insert to authenticated
  with check (
    private.has_warehouse_permission('inventory.stock.post', warehouse_id)
    or private.has_warehouse_permission('production.batch.execute', warehouse_id)
  );

-- inventory_transfers: WAREHOUSE / LOCATION scoped SELECT, INSERT, UPDATE
drop policy if exists inventory_transfers_select on public.inventory_transfers;
create policy inventory_transfers_select on public.inventory_transfers
  for select to authenticated
  using (
    private.has_warehouse_permission('inventory.transfer.view', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.view', to_warehouse_id)
    or private.has_warehouse_permission('inventory.stock.view', from_warehouse_id)
    or private.has_warehouse_permission('inventory.stock.view', to_warehouse_id)
  );

drop policy if exists inventory_transfers_insert on public.inventory_transfers;
create policy inventory_transfers_insert on public.inventory_transfers
  for insert to authenticated
  with check (
    private.has_warehouse_permission('inventory.transfer.create', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.create', to_warehouse_id)
  );

drop policy if exists inventory_transfers_update on public.inventory_transfers;
create policy inventory_transfers_update on public.inventory_transfers
  for update to authenticated
  using (
    private.has_warehouse_permission('inventory.transfer.create', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.approve', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.execute', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.execute', to_warehouse_id)
  )
  with check (
    private.has_warehouse_permission('inventory.transfer.create', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.approve', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.execute', from_warehouse_id)
    or private.has_warehouse_permission('inventory.transfer.execute', to_warehouse_id)
  );

-- production_batches: WAREHOUSE / LOCATION scoped SELECT, INSERT, UPDATE
drop policy if exists production_batches_select on public.production_batches;
create policy production_batches_select on public.production_batches
  for select to authenticated
  using (
    private.has_warehouse_permission('production.batch.view', warehouse_id)
    or private.has_warehouse_permission('production.plan.view', warehouse_id)
    or private.has_permission('inventory.reports.view')
  );

drop policy if exists production_batches_insert on public.production_batches;
create policy production_batches_insert on public.production_batches
  for insert to authenticated
  with check (private.has_warehouse_permission('production.batch.create', warehouse_id));

drop policy if exists production_batches_update on public.production_batches;
create policy production_batches_update on public.production_batches
  for update to authenticated
  using (
    private.has_warehouse_permission('production.batch.execute', warehouse_id)
    or private.has_warehouse_permission('production.batch.close', warehouse_id)
  )
  with check (
    private.has_warehouse_permission('production.batch.execute', warehouse_id)
    or private.has_warehouse_permission('production.batch.close', warehouse_id)
  );

-- goods_receipts: WAREHOUSE / LOCATION scoped SELECT, INSERT, UPDATE
drop policy if exists goods_receipts_select on public.goods_receipts;
create policy goods_receipts_select on public.goods_receipts
  for select to authenticated
  using (
    private.has_warehouse_permission('procurement.goods_receipt.view', warehouse_id)
    or private.has_own_permission('procurement.goods_receipt.view', created_by, receiving_employee_id)
  );

drop policy if exists goods_receipts_insert on public.goods_receipts;
create policy goods_receipts_insert on public.goods_receipts
  for insert to authenticated
  with check (private.has_warehouse_permission('procurement.goods_receipt.create', warehouse_id));

drop policy if exists goods_receipts_update on public.goods_receipts;
create policy goods_receipts_update on public.goods_receipts
  for update to authenticated
  using (
    private.has_any_permission(array[
      'procurement.goods_receipt.create',
      'procurement.goods_receipt.update',
      'procurement.goods_receipt.submit',
      'procurement.goods_receipt.review',
      'procurement.goods_receipt.approve',
      'procurement.goods_receipt.post',
      'procurement.goods_receipt.cancel'
    ])
    or private.has_warehouse_permission('procurement.goods_receipt.update', warehouse_id)
    or private.has_warehouse_permission('procurement.goods_receipt.create', warehouse_id)
  )
  with check (
    private.has_any_permission(array[
      'procurement.goods_receipt.create',
      'procurement.goods_receipt.update',
      'procurement.goods_receipt.submit',
      'procurement.goods_receipt.review',
      'procurement.goods_receipt.approve',
      'procurement.goods_receipt.post',
      'procurement.goods_receipt.cancel'
    ])
    or private.has_warehouse_permission('procurement.goods_receipt.update', warehouse_id)
    or private.has_warehouse_permission('procurement.goods_receipt.create', warehouse_id)
  );

-- purchase_orders: DEPARTMENT / WAREHOUSE / OWN_RECORDS scoped SELECT, INSERT, UPDATE
drop policy if exists purchase_orders_select on public.purchase_orders;
create policy purchase_orders_select on public.purchase_orders
  for select to authenticated
  using (
    private.has_scoped_permission('procurement.purchase_order.view', department_id)
    or private.has_warehouse_permission('procurement.purchase_order.view', delivery_warehouse_id)
    or private.has_own_permission('procurement.purchase_order.view', created_by, procurement_officer_employee_id)
  );

drop policy if exists purchase_orders_insert on public.purchase_orders;
create policy purchase_orders_insert on public.purchase_orders
  for insert to authenticated
  with check (
    private.has_scoped_permission('procurement.purchase_order.create', department_id)
    or private.has_warehouse_permission('procurement.purchase_order.create', delivery_warehouse_id)
  );

drop policy if exists purchase_orders_update on public.purchase_orders;
create policy purchase_orders_update on public.purchase_orders
  for update to authenticated
  using (
    private.has_any_permission(array[
      'procurement.purchase_order.create',
      'procurement.purchase_order.update',
      'procurement.purchase_order.submit',
      'procurement.purchase_order.approve',
      'procurement.purchase_order.issue',
      'procurement.purchase_order.amend',
      'procurement.purchase_order.cancel',
      'procurement.purchase_order.close',
      'procurement.goods_receipt.post'
    ])
    or private.has_scoped_permission('procurement.purchase_order.update', department_id)
    or private.has_own_permission('procurement.purchase_order.update', created_by, procurement_officer_employee_id)
  )
  with check (
    private.has_any_permission(array[
      'procurement.purchase_order.create',
      'procurement.purchase_order.update',
      'procurement.purchase_order.submit',
      'procurement.purchase_order.approve',
      'procurement.purchase_order.issue',
      'procurement.purchase_order.amend',
      'procurement.purchase_order.cancel',
      'procurement.purchase_order.close',
      'procurement.goods_receipt.post'
    ])
    or private.has_scoped_permission('procurement.purchase_order.update', department_id)
    or private.has_own_permission('procurement.purchase_order.update', created_by, procurement_officer_employee_id)
  );

-- purchase_requisitions: DEPARTMENT / OWN_RECORDS scoped INSERT & UPDATE
drop policy if exists purchase_requisitions_insert on public.purchase_requisitions;
create policy purchase_requisitions_insert on public.purchase_requisitions
  for insert to authenticated
  with check (
    private.has_scoped_permission('procurement.requisition.create', department_id)
    or private.has_own_permission('procurement.requisition.create', created_by, requesting_employee_id)
  );

drop policy if exists purchase_requisitions_update on public.purchase_requisitions;
create policy purchase_requisitions_update on public.purchase_requisitions
  for update to authenticated
  using (
    private.has_any_permission(array[
      'procurement.requisition.create',
      'procurement.requisition.update',
      'procurement.requisition.submit',
      'procurement.requisition.approve',
      'procurement.requisition.reject',
      'procurement.requisition.cancel',
      'procurement.requisition.manage'
    ])
    or private.has_scoped_permission('procurement.requisition.update', department_id)
    or private.has_own_permission('procurement.requisition.update', created_by, requesting_employee_id)
  )
  with check (
    private.has_any_permission(array[
      'procurement.requisition.create',
      'procurement.requisition.update',
      'procurement.requisition.submit',
      'procurement.requisition.approve',
      'procurement.requisition.reject',
      'procurement.requisition.cancel',
      'procurement.requisition.manage'
    ])
    or private.has_scoped_permission('procurement.requisition.update', department_id)
    or private.has_own_permission('procurement.requisition.update', created_by, requesting_employee_id)
  );

-- quality_inspections & quality_ncrs: ASSIGNED_RECORDS / OWN_RECORDS scoped UPDATE
drop policy if exists quality_inspections_update on public.quality_inspections;
create policy quality_inspections_update on public.quality_inspections
  for update to authenticated
  using (
    private.has_permission('quality.inspection.manage')
    or private.has_assigned_permission('quality.inspection.manage', null, inspected_by)
    or private.has_own_permission('quality.inspection.manage', created_by, null)
  )
  with check (
    private.has_permission('quality.inspection.manage')
    or private.has_assigned_permission('quality.inspection.manage', null, inspected_by)
    or private.has_own_permission('quality.inspection.manage', created_by, null)
  );

drop policy if exists quality_ncrs_update on public.quality_ncrs;
create policy quality_ncrs_update on public.quality_ncrs
  for update to authenticated
  using (
    private.has_permission('quality.ncr.update')
    or private.has_assigned_permission('quality.ncr.update', null, detected_by)
    or private.has_own_permission('quality.ncr.update', created_by, null)
  )
  with check (
    private.has_permission('quality.ncr.update')
    or private.has_assigned_permission('quality.ncr.update', null, detected_by)
    or private.has_own_permission('quality.ncr.update', created_by, null)
  );

-- dispatches: WAREHOUSE / LOCATION scoped UPDATE
drop policy if exists dispatches_update on public.dispatches;
create policy dispatches_update on public.dispatches
  for update to authenticated
  using (
    private.has_warehouse_permission('dispatch.dispatch.update', warehouse_id)
    or private.has_warehouse_permission('dispatch.dispatch.approve', warehouse_id)
  )
  with check (
    private.has_warehouse_permission('dispatch.dispatch.update', warehouse_id)
    or private.has_warehouse_permission('dispatch.dispatch.approve', warehouse_id)
  );

-- export_shipments: ENTITY scoped UPDATE
drop policy if exists export_shipments_update_entity on public.export_shipments;
create policy export_shipments_update_entity on public.export_shipments
  for update to authenticated
  using (private.has_entity_permission('export.shipment.manage', 'export_shipment', id))
  with check (private.has_entity_permission('export.shipment.manage', 'export_shipment', id));

-- ---------------------------------------------------------------------------
-- 8. W1E-009 (P2): Storage ENTITY-scope parity & storage.objects UPDATE policy
-- ---------------------------------------------------------------------------
create or replace function private.can_read_storage_bucket(p_bucket_id text, p_object_path text default '')
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and (
      case p_bucket_id
        when 'export-trade-docs' then
          private.has_permission('export.shipment.view')
          or private.has_permission('documents.document.view')
        when 'operational-docs' then
          private.has_permission('documents.document.view')
          or private.has_permission('dispatch.dispatch.view')
          or private.has_permission('quality.certificate.view')
        when 'financial-docs' then
          private.has_permission('finance.journal.view')
          or private.has_permission('treasury.payment.view')
          or private.has_permission('treasury.bank_account.view')
        when 'staff-records' then
          private.has_permission('employees.employee.view')
          or split_part(coalesce(p_object_path, ''), '/', 1) = auth.uid()::text
        else false
      end
      or (
        p_object_path is not null
        and length(btrim(p_object_path)) > 0
        and exists (
          select 1
          from public.documents d
          where d.bucket_id = p_bucket_id
            and d.object_path = p_object_path
            and d.entity_id is not null
            and private.has_entity_permission('documents.document.view', d.entity_type, d.entity_id)
        )
      )
    ),
    false
  );
$$;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    execute 'drop policy if exists wave1c_storage_update on storage.objects';
    execute $pol$
      create policy wave1c_storage_update on storage.objects
        for update to authenticated
        using (
          bucket_id in ('export-trade-docs', 'operational-docs', 'financial-docs', 'staff-records')
          and private.can_write_storage_bucket(bucket_id)
        )
        with check (
          bucket_id in ('export-trade-docs', 'operational-docs', 'financial-docs', 'staff-records')
          and private.can_write_storage_bucket(bucket_id)
        )
    $pol$;
  end if;
end;
$$;
