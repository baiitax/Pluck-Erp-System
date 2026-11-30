-- 0085 — Wave 1 permission seeds & role grants (Dual Portals, Private Storage, Non-Disputed Domains)
-- Uses ONLY existing declared permission actions (view, create, update, manage, upload).

insert into public.permissions (module, resource, action, code, description)
values
  ('portal', 'management', 'view', 'portal.management.view', 'Access the Management Portal (/management/**).'),
  ('portal', 'operations', 'view', 'portal.operations.view', 'Access the Operations Portal (/operations/**).'),
  ('tickets', 'ticket', 'view', 'tickets.ticket.view', 'View internal recommendations and support tickets.'),
  ('tickets', 'ticket', 'create', 'tickets.ticket.create', 'Submit new internal recommendations and tickets.'),
  ('tickets', 'ticket', 'manage', 'tickets.ticket.manage', 'Assign, update, and resolve internal tickets.'),
  ('treasury', 'bank_account', 'view', 'treasury.bank_account.view', 'View company bank accounts and daily closing balances.'),
  ('treasury', 'bank_account', 'manage', 'treasury.bank_account.manage', 'Create and manage company bank accounts and closing balances.'),
  ('dispatch', 'dispatch', 'create', 'dispatch.dispatch.create', 'Create outbound dispatch records and waybills.'),
  ('dispatch', 'dispatch', 'update', 'dispatch.dispatch.update', 'Update outbound dispatch records and logistics expenses.'),
  ('documents', 'storage', 'upload', 'documents.storage.upload', 'Upload files to private ERP Supabase Storage buckets.')
on conflict (code) do update
  set description = excluded.description;

-- Seed Wave 1 grants using private.seed_role_permissions() defined in 0027.
select private.seed_role_permissions(
  'super_administrator',
  array[
    'portal.management.view',
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'tickets.ticket.manage',
    'treasury.bank_account.view',
    'treasury.bank_account.manage',
    'dispatch.dispatch.create',
    'dispatch.dispatch.update',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'system_administrator',
  array[
    'portal.management.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'tickets.ticket.manage',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'managing_director',
  array[
    'portal.management.view',
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'tickets.ticket.manage',
    'treasury.bank_account.view',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'general_manager',
  array[
    'portal.management.view',
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'tickets.ticket.manage',
    'treasury.bank_account.view',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'management_officer',
  array[
    'portal.management.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'treasury.bank_account.view',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'procurement_officer',
  array[
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'storekeeper',
  array[
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'dispatch.dispatch.create',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'factory_operator',
  array[
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create'
  ]::text[]
);

select private.seed_role_permissions(
  'factory_supervisor',
  array[
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'quality_control_officer',
  array[
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'sales_officer',
  array[
    'portal.management.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'logistics_officer',
  array[
    'portal.operations.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'dispatch.dispatch.create',
    'dispatch.dispatch.update',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'finance_manager',
  array[
    'portal.management.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'treasury.bank_account.view',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'finance_officer',
  array[
    'portal.management.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'treasury.bank_account.view',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'treasury_officer',
  array[
    'portal.management.view',
    'tickets.ticket.view',
    'tickets.ticket.create',
    'treasury.bank_account.view',
    'treasury.bank_account.manage',
    'documents.storage.upload'
  ]::text[]
);

select private.seed_role_permissions(
  'auditor',
  array[
    'portal.management.view',
    'portal.operations.view',
    'tickets.ticket.view',
    'treasury.bank_account.view'
  ]::text[]
);
