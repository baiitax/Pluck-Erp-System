-- 0086 — Wave 1C Private Supabase Storage Buckets, Storage RLS & Document Metadata Registry (DEF-006)
--
-- Creates:
--  1. public.documents metadata registry (RLS enabled, bucket-aware + ENTITY-scoped policies).
--  2. 4 private Supabase Storage buckets (public = false) + strict storage.objects RLS policies
--     when the Supabase `storage` schema is present.

-- ---------------------------------------------------------------------------
-- 1. public.documents metadata registry
-- ---------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  object_path text not null,
  original_filename text not null,
  mime_type text not null,
  size_bytes bigint not null,
  sha256_checksum text,
  entity_type text not null,
  entity_id uuid,
  title text,
  description text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_bucket_check
    check (bucket_id in ('export-trade-docs', 'operational-docs', 'financial-docs', 'staff-records')),
  constraint documents_object_path_safe
    check (
      length(btrim(object_path)) > 0
      and object_path not like '/%'
      and object_path not like '%..%'
    ),
  constraint documents_size_positive check (size_bytes > 0 and size_bytes <= 26214400),
  constraint documents_bucket_object_unique unique (bucket_id, object_path)
);

create index if not exists documents_bucket_idx on public.documents (bucket_id);
create index if not exists documents_entity_idx on public.documents (entity_type, entity_id);
create index if not exists documents_uploaded_by_idx on public.documents (uploaded_by);

alter table public.documents enable row level security;

-- Helper enforcing per-bucket read authorization (shared by public.documents and storage.objects).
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
    ),
    false
  );
$$;

create or replace function private.can_write_storage_bucket(p_bucket_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    private.is_active_principal()
    and private.has_permission('documents.storage.upload')
    and (
      case p_bucket_id
        when 'export-trade-docs' then
          private.has_permission('export.shipment.manage')
          or private.has_permission('documents.document.manage')
        when 'operational-docs' then
          private.has_permission('documents.document.manage')
          or private.has_permission('dispatch.dispatch.create')
          or private.has_permission('dispatch.dispatch.update')
          or private.has_permission('quality.inspection.manage')
        when 'financial-docs' then
          private.has_permission('finance.journal.post')
          or private.has_permission('treasury.payment.manage')
          or private.has_permission('treasury.bank_account.manage')
          or private.has_permission('documents.document.manage')
        when 'staff-records' then
          private.has_permission('employees.employee.update')
          or private.has_permission('employees.employee.create')
        else false
      end
    ),
    false
  );
$$;

revoke all on function private.can_read_storage_bucket(text, text) from public;
revoke all on function private.can_write_storage_bucket(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function private.can_read_storage_bucket(text, text) from anon';
    execute 'revoke all on function private.can_write_storage_bucket(text) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function private.can_read_storage_bucket(text, text) to authenticated';
    execute 'grant execute on function private.can_write_storage_bucket(text) to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function private.can_read_storage_bucket(text, text) to service_role';
    execute 'grant execute on function private.can_write_storage_bucket(text) to service_role';
  end if;
end;
$$;

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents
  for select to authenticated
  using (
    private.can_read_storage_bucket(bucket_id, object_path)
    or (
      entity_id is not null
      and private.has_entity_permission('documents.document.view', entity_type, entity_id)
    )
  );

drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents
  for insert to authenticated
  with check (
    private.can_write_storage_bucket(bucket_id)
    and (uploaded_by is null or uploaded_by = auth.uid())
  );

drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents
  for update to authenticated
  using (private.can_write_storage_bucket(bucket_id) and private.has_permission('documents.document.manage'))
  with check (private.can_write_storage_bucket(bucket_id) and private.has_permission('documents.document.manage'));

drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents
  for delete to authenticated
  using (private.has_permission('documents.document.manage'));

-- ---------------------------------------------------------------------------
-- 2. Provision the 4 private Supabase Storage buckets & storage.objects RLS
--    (Executed whenever Supabase's `storage` schema is present.)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values
      (
        'export-trade-docs',
        'export-trade-docs',
        false,
        26214400,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
      ),
      (
        'operational-docs',
        'operational-docs',
        false,
        15728640,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/csv']
      ),
      (
        'financial-docs',
        'financial-docs',
        false,
        26214400,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
      ),
      (
        'staff-records',
        'staff-records',
        false,
        10485760,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
      )
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    execute 'alter table storage.objects enable row level security';

    execute 'drop policy if exists wave1c_storage_select on storage.objects';
    execute $pol$
      create policy wave1c_storage_select on storage.objects
        for select to authenticated
        using (
          bucket_id in ('export-trade-docs', 'operational-docs', 'financial-docs', 'staff-records')
          and private.can_read_storage_bucket(bucket_id, name)
        )
    $pol$;

    execute 'drop policy if exists wave1c_storage_insert on storage.objects';
    execute $pol$
      create policy wave1c_storage_insert on storage.objects
        for insert to authenticated
        with check (
          bucket_id in ('export-trade-docs', 'operational-docs', 'financial-docs', 'staff-records')
          and private.can_write_storage_bucket(bucket_id)
        )
    $pol$;

    execute 'drop policy if exists wave1c_storage_delete on storage.objects';
    execute $pol$
      create policy wave1c_storage_delete on storage.objects
        for delete to authenticated
        using (
          bucket_id in ('export-trade-docs', 'operational-docs', 'financial-docs', 'staff-records')
          and private.has_permission('documents.document.manage')
        )
    $pol$;
  end if;
end;
$$;

-- Explicit table ACLs: authenticated enters RLS; anon & public remain denied.
revoke all on table public.documents from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.documents from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select, insert, update, delete on table public.documents to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on table public.documents to service_role';
  end if;
end;
$$;
