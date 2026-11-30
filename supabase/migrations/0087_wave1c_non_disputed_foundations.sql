-- 0087 — Wave 1C Non-Disputed Base Tables ONLY
--
-- Scope (strictly Section 7.2 compliant):
--   Creates base normalized tables for:
--     1. public.tickets                 (internal recommendations / support tickets)
--     2. public.bank_accounts           (company bank master)
--     3. public.bank_closing_balances   (raw daily closing balance entries)
--     4. public.export_shipments        (base export shipment headers)
--     5. public.dispatches              (base outbound dispatch headers — NON-UNIQUE waybill_no index
--                                        per Phase 00 data-quality finding of legacy duplicate waybill_no)
--     6. public.logistics_expenses      (raw per-dispatch logistics expense entries)
--
-- Explicitly EXCLUDES any disputed business formulas, valuation methods, ATP/stock-deduction RPCs,
-- or derived P&L views (Q-02..Q-15, AD-02, AD-04, BR-002/005/009-013/017/018/020-024 remain blocked).

-- ---------------------------------------------------------------------------
-- 1. public.tickets
-- ---------------------------------------------------------------------------
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique,
  title text not null,
  description text not null,
  category text not null default 'recommendation',
  priority text not null default 'medium',
  status text not null default 'open',
  department_id uuid references public.departments (id) on delete set null,
  submitted_by uuid not null references public.profiles (id) on delete restrict,
  assigned_to uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  resolution_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tickets_priority_check check (priority in ('low', 'medium', 'high', 'urgent')),
  constraint tickets_status_check check (status in ('open', 'in_progress', 'resolved', 'closed', 'cancelled'))
);

create index if not exists tickets_status_idx on public.tickets (status);
create index if not exists tickets_submitted_by_idx on public.tickets (submitted_by);
create index if not exists tickets_assigned_to_idx on public.tickets (assigned_to);

alter table public.tickets enable row level security;

drop policy if exists tickets_select on public.tickets;
create policy tickets_select on public.tickets
  for select to authenticated
  using (
    private.has_scoped_permission('tickets.ticket.view', department_id)
    or private.has_own_permission('tickets.ticket.view', submitted_by, null)
    or private.has_assigned_permission('tickets.ticket.view', null, assigned_to)
    or (private.is_active_principal() and (submitted_by = auth.uid() or assigned_to = auth.uid()))
  );

drop policy if exists tickets_insert on public.tickets;
create policy tickets_insert on public.tickets
  for insert to authenticated
  with check (
    private.has_permission('tickets.ticket.create')
    and submitted_by = auth.uid()
  );

drop policy if exists tickets_update on public.tickets;
create policy tickets_update on public.tickets
  for update to authenticated
  using (
    private.has_permission('tickets.ticket.manage')
    or (private.is_active_principal() and submitted_by = auth.uid() and status = 'open')
  )
  with check (
    private.has_permission('tickets.ticket.manage')
    or (private.is_active_principal() and submitted_by = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 2. public.bank_accounts
-- ---------------------------------------------------------------------------
create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  account_name text not null,
  bank_name text not null,
  account_number text not null,
  currency_code text not null default 'NGN',
  branch_name text,
  swift_code text,
  iban text,
  is_active boolean not null default true,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bank_accounts_currency_check check (currency_code ~ '^[A-Z]{3}$'),
  constraint bank_accounts_unique_acct unique (bank_name, account_number)
);

alter table public.bank_accounts enable row level security;

drop policy if exists bank_accounts_select on public.bank_accounts;
create policy bank_accounts_select on public.bank_accounts
  for select to authenticated
  using (
    private.has_permission('treasury.bank_account.view')
    or private.has_permission('treasury.payment.view')
  );

drop policy if exists bank_accounts_manage on public.bank_accounts;
create policy bank_accounts_manage on public.bank_accounts
  for all to authenticated
  using (private.has_permission('treasury.bank_account.manage'))
  with check (private.has_permission('treasury.bank_account.manage'));

-- ---------------------------------------------------------------------------
-- 3. public.bank_closing_balances (raw recorded balances only — no disputed net-cash views)
-- ---------------------------------------------------------------------------
create table if not exists public.bank_closing_balances (
  id uuid primary key default gen_random_uuid(),
  bank_account_id uuid not null references public.bank_accounts (id) on delete restrict,
  balance_date date not null,
  closing_balance numeric(20, 2) not null,
  currency_code text not null default 'NGN',
  notes text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bank_closing_balances_currency_check check (currency_code ~ '^[A-Z]{3}$'),
  constraint bank_closing_balances_acct_date_unique unique (bank_account_id, balance_date)
);

create index if not exists bank_closing_balances_date_idx
  on public.bank_closing_balances (balance_date desc);

alter table public.bank_closing_balances enable row level security;

drop policy if exists bank_closing_balances_select on public.bank_closing_balances;
create policy bank_closing_balances_select on public.bank_closing_balances
  for select to authenticated
  using (
    private.has_permission('treasury.bank_account.view')
    or private.has_permission('treasury.payment.view')
  );

drop policy if exists bank_closing_balances_manage on public.bank_closing_balances;
create policy bank_closing_balances_manage on public.bank_closing_balances
  for all to authenticated
  using (private.has_permission('treasury.bank_account.manage'))
  with check (private.has_permission('treasury.bank_account.manage'));

-- ---------------------------------------------------------------------------
-- 4. public.export_shipments (base header only — no disputed FX/margin formulas)
-- ---------------------------------------------------------------------------
create table if not exists public.export_shipments (
  id uuid primary key default gen_random_uuid(),
  shipment_reference text not null unique,
  customer_id uuid references public.customers (id) on delete restrict,
  nxp_number text,
  container_number text,
  vessel_name text,
  port_of_loading text,
  port_of_discharge text,
  destination_country text,
  currency_code text not null default 'USD',
  shipment_date date,
  estimated_arrival_date date,
  status text not null default 'draft',
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint export_shipments_currency_check check (currency_code ~ '^[A-Z]{3}$'),
  constraint export_shipments_status_check
    check (status in ('draft', 'documented', 'in_transit', 'arrived', 'cleared', 'closed', 'cancelled'))
);

create index if not exists export_shipments_customer_idx on public.export_shipments (customer_id);
create index if not exists export_shipments_status_idx on public.export_shipments (status);

alter table public.export_shipments enable row level security;

drop policy if exists export_shipments_select on public.export_shipments;
create policy export_shipments_select on public.export_shipments
  for select to authenticated
  using (
    private.has_permission('export.shipment.view')
    or private.has_entity_permission('export.shipment.view', 'export_shipment', id)
  );

drop policy if exists export_shipments_manage on public.export_shipments;
create policy export_shipments_manage on public.export_shipments
  for all to authenticated
  using (private.has_permission('export.shipment.manage'))
  with check (private.has_permission('export.shipment.manage'));

-- ---------------------------------------------------------------------------
-- 5. public.dispatches
--    NOTE (Section 7.2 verification): Legacy `dispatch_sheet` has 1 verified duplicate
--    `waybill_no` in Phase 00 `data-quality.md`. Therefore `(waybill_no, product_id)` is
--    indexed NON-UNIQUE until legacy deduplication & split-load rules are business-approved.
-- ---------------------------------------------------------------------------
create table if not exists public.dispatches (
  id uuid primary key default gen_random_uuid(),
  tracking_id text not null unique,
  waybill_no text not null,
  batch_no text,
  product_id uuid references public.products (id) on delete restrict,
  customer_id uuid references public.customers (id) on delete restrict,
  warehouse_id uuid references public.warehouses (id) on delete restrict,
  export_shipment_id uuid references public.export_shipments (id) on delete set null,
  dispatch_date date not null default current_date,
  expected_delivery_date date,
  quantity integer not null check (quantity > 0),
  tonnage_kg numeric(18, 3) not null check (tonnage_kg > 0),
  truck_no text,
  agent_name text,
  agent_phone text,
  driver_name text,
  driver_phone text,
  escort_name text,
  escort_phone text,
  status text not null default 'in_transit',
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dispatches_status_check
    check (status in ('draft', 'in_transit', 'delivered', 'offloaded', 'cancelled'))
);

-- Deliberately NON-UNIQUE per verified legacy duplicate waybill_no finding.
create index if not exists dispatches_waybill_product_idx on public.dispatches (waybill_no, product_id);
create index if not exists dispatches_warehouse_idx on public.dispatches (warehouse_id);
create index if not exists dispatches_customer_idx on public.dispatches (customer_id);
create index if not exists dispatches_date_idx on public.dispatches (dispatch_date desc);

alter table public.dispatches enable row level security;

drop policy if exists dispatches_select on public.dispatches;
create policy dispatches_select on public.dispatches
  for select to authenticated
  using (
    private.has_permission('dispatch.dispatch.view')
    or private.has_warehouse_permission('dispatch.dispatch.view', warehouse_id)
  );

drop policy if exists dispatches_insert on public.dispatches;
create policy dispatches_insert on public.dispatches
  for insert to authenticated
  with check (
    private.has_permission('dispatch.dispatch.create')
    or private.has_warehouse_permission('dispatch.dispatch.create', warehouse_id)
  );

drop policy if exists dispatches_update on public.dispatches;
create policy dispatches_update on public.dispatches
  for update to authenticated
  using (
    private.has_permission('dispatch.dispatch.update')
    or private.has_permission('dispatch.dispatch.approve')
  )
  with check (
    private.has_permission('dispatch.dispatch.update')
    or private.has_permission('dispatch.dispatch.approve')
  );

-- ---------------------------------------------------------------------------
-- 6. public.logistics_expenses (raw currency-denominated costs only)
-- ---------------------------------------------------------------------------
create table if not exists public.logistics_expenses (
  id uuid primary key default gen_random_uuid(),
  dispatch_id uuid not null references public.dispatches (id) on delete restrict,
  expense_date date not null default current_date,
  category text not null,
  description text,
  amount numeric(18, 2) not null check (amount >= 0),
  currency_code text not null default 'NGN',
  receipt_document_id uuid references public.documents (id) on delete set null,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint logistics_expenses_currency_check check (currency_code ~ '^[A-Z]{3}$')
);

create index if not exists logistics_expenses_dispatch_idx on public.logistics_expenses (dispatch_id);
create index if not exists logistics_expenses_date_idx on public.logistics_expenses (expense_date desc);

alter table public.logistics_expenses enable row level security;

drop policy if exists logistics_expenses_select on public.logistics_expenses;
create policy logistics_expenses_select on public.logistics_expenses
  for select to authenticated
  using (
    private.has_permission('dispatch.dispatch.view')
    or private.has_permission('expenses.expense.view')
  );

drop policy if exists logistics_expenses_manage on public.logistics_expenses;
create policy logistics_expenses_manage on public.logistics_expenses
  for all to authenticated
  using (
    private.has_permission('dispatch.dispatch.update')
    or private.has_permission('expenses.expense.create')
  )
  with check (
    private.has_permission('dispatch.dispatch.update')
    or private.has_permission('expenses.expense.create')
  );

-- Explicit table ACLs: authenticated enters RLS; anon & public remain denied.
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'tickets',
    'bank_accounts',
    'bank_closing_balances',
    'export_shipments',
    'dispatches',
    'logistics_expenses'
  ] loop
    execute format('revoke all on table public.%I from public', v_tbl);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table public.%I from anon', v_tbl);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant select, insert, update, delete on table public.%I to authenticated', v_tbl);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant all on table public.%I to service_role', v_tbl);
    end if;
  end loop;
end;
$$;
