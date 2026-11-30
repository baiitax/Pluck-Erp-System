import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  actAsAnon,
  actAsAuthenticated,
  actAsSuperuser,
  createTestDatabase,
  seedUser,
} from "../helpers/pglite";

describe("Wave 1C — Private Storage Buckets, Document Registry & Non-Disputed Base Tables", () => {
  let db: PGlite;
  let treasuryId: string;
  let operatorId: string;
  let logisticsId: string;
  let auditorId: string;
  let superAdminId: string;
  let whId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
    await actAsSuperuser(db);

    const site = await db.query<{ id: string }>(
      `insert into public.sites (site_code, name, country, site_type)
       values ('KNO-1C', 'Kano Plant 1C', 'NG', 'factory') returning id`,
    );
    const wh = await db.query<{ id: string }>(
      `insert into public.warehouses (warehouse_code, site_id, name)
       values ('WH-1C', $1, 'Main Export Store') returning id`,
      [site.rows[0]!.id],
    );
    whId = wh.rows[0]!.id;

    superAdminId = (await seedUser(db, { email: "admin1c@pluck.local", roleCodes: ["super_administrator"] })).id;
    treasuryId = (await seedUser(db, { email: "treasury1c@pluck.local", roleCodes: ["treasury_officer"] })).id;
    operatorId = (await seedUser(db, { email: "op1c@pluck.local", roleCodes: ["factory_operator"] })).id;
    logisticsId = (await seedUser(db, { email: "log1c@pluck.local", roleCodes: ["logistics_officer"] })).id;
    auditorId = (await seedUser(db, { email: "aud1c@pluck.local", roleCodes: ["auditor"] })).id;
  });

  afterAll(async () => {
    await db.close();
  });

  it("enables RLS on all 7 new Wave 1C tables and rejects anon access", async () => {
    await actAsSuperuser(db);
    const expectedTables = [
      "documents",
      "tickets",
      "bank_accounts",
      "bank_closing_balances",
      "export_shipments",
      "dispatches",
      "logistics_expenses",
    ];
    const res = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = any($1::text[])
       order by c.relname`,
      [expectedTables],
    );
    expect(res.rows.map((r) => r.relname).sort()).toEqual([...expectedTables].sort());
    expect(res.rows.every((r) => r.relrowsecurity === true)).toBe(true);

    await actAsAnon(db);
    await expect(db.query(`select * from public.bank_accounts`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`select * from public.documents`)).rejects.toThrow(/permission denied/);
  });

  it("enforces private Storage bucket creation (public = false) & storage.objects RLS when storage schema exists", async () => {
    // Run migrations 0001..0087 against a fresh PGlite instance with Supabase `storage` schema bootstrapped
    const storageDb = new PGlite();
    await storageDb.exec(`
      do $$ begin
        if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
        if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
        if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
      end $$;
      create schema if not exists auth;
      create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz not null default now());
      create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
      grant usage on schema auth to authenticated, anon, service_role;
      grant execute on function auth.uid() to authenticated, anon, service_role;
      grant execute on function auth.jwt() to authenticated, anon, service_role;

      create schema if not exists storage;
      create table if not exists storage.buckets (
        id text primary key,
        name text not null,
        public boolean not null default false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
      create table if not exists storage.objects (
        id uuid primary key default gen_random_uuid(),
        bucket_id text not null references storage.buckets (id),
        name text not null
      );
      grant usage on schema storage to authenticated, service_role;
      grant select, insert, delete on storage.objects to authenticated;
    `);

    const migrationsDir = join(process.cwd(), "supabase", "migrations");
    for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
      await storageDb.exec(readFileSync(join(migrationsDir, file), "utf8"));
    }

    const buckets = await storageDb.query<{ id: string; public: boolean }>(
      `select id, public from storage.buckets order by id`,
    );
    expect(buckets.rows).toEqual([
      { id: "export-trade-docs", public: false },
      { id: "financial-docs", public: false },
      { id: "operational-docs", public: false },
      { id: "staff-records", public: false },
    ]);

    const op = await seedUser(storageDb, { email: "op-st@pluck.local", roleCodes: ["factory_operator"] });
    const tr = await seedUser(storageDb, { email: "tr-st@pluck.local", roleCodes: ["treasury_officer"] });
    await storageDb.query(
      `insert into storage.objects (bucket_id, name) values ('financial-docs', '2026/bank-stmt.pdf')`,
    );

    // Treasury officer CAN read financial-docs; factory operator CANNOT!
    await actAsAuthenticated(storageDb, tr.id);
    expect((await storageDb.query(`select name from storage.objects`)).rows).toHaveLength(1);

    await actAsAuthenticated(storageDb, op.id);
    expect((await storageDb.query(`select name from storage.objects`)).rows).toHaveLength(0);
    await expect(
      storageDb.query(`insert into storage.objects (bucket_id, name) values ('financial-docs', 'hack.pdf')`),
    ).rejects.toThrow();

    await storageDb.close();
  });

  it("isolates financial bank_accounts & bank_closing_balances to treasury/finance/auditor", async () => {
    await actAsAuthenticated(db, treasuryId);
    const acct = await db.query<{ id: string }>(
      `insert into public.bank_accounts (account_name, bank_name, account_number, currency_code)
       values ('Pluck Operations NGN', 'Zenith Bank', '1012345678', 'NGN') returning id`,
    );
    await db.query(
      `insert into public.bank_closing_balances (bank_account_id, balance_date, closing_balance, currency_code)
       values ($1, '2026-11-29', 15000000.00, 'NGN')`,
      [acct.rows[0]!.id],
    );

    // Factory operator sees ZERO bank accounts or closing balances
    await actAsAuthenticated(db, operatorId);
    expect((await db.query(`select * from public.bank_accounts`)).rows).toHaveLength(0);
    expect((await db.query(`select * from public.bank_closing_balances`)).rows).toHaveLength(0);

    // Auditor can read, CANNOT write
    await actAsAuthenticated(db, auditorId);
    expect((await db.query(`select * from public.bank_accounts`)).rows).toHaveLength(1);
    await expect(
      db.query(
        `insert into public.bank_accounts (account_name, bank_name, account_number)
         values ('Illegal', 'GTBank', '0000000001')`,
      ),
    ).rejects.toThrow();
  });

  it("supports split-load / duplicate waybill_no on dispatches (Section 7.2 legacy verification) and isolates logistics_expenses", async () => {
    await actAsAuthenticated(db, logisticsId);
    const d1 = await db.query<{ id: string }>(
      `insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg, truck_no)
       values ('TRK-001', 'WB-LEGACY-DUP', $1, 200, 10000.000, 'KNO-123AA') returning id`,
      [whId],
    );
    // Second split-load row sharing same waybill_no MUST succeed (non-unique index per legacy duplicate finding)
    await db.query(
      `insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg, truck_no)
       values ('TRK-002', 'WB-LEGACY-DUP', $1, 150, 7500.000, 'KNO-123AA')`,
      [whId],
    );

    await db.query(
      `insert into public.logistics_expenses (dispatch_id, category, amount, currency_code)
       values ($1, 'diesel', 450000.00, 'NGN')`,
      [d1.rows[0]!.id],
    );

    expect((await db.query(`select * from public.dispatches`)).rows).toHaveLength(2);
    expect((await db.query(`select * from public.logistics_expenses`)).rows).toHaveLength(1);

    // Factory operator sees ZERO dispatches and ZERO logistics expenses
    await actAsAuthenticated(db, operatorId);
    expect((await db.query(`select * from public.dispatches`)).rows).toHaveLength(0);
    expect((await db.query(`select * from public.logistics_expenses`)).rows).toHaveLength(0);
  });

  it("enforces tickets, documents path-safety constraint, and export_shipments RLS", async () => {
    await actAsAuthenticated(db, operatorId);
    await db.query(
      `insert into public.tickets (ticket_number, title, description, submitted_by)
       values ('TKT-0001', 'Scale calibration', 'Weighbridge 2 drifts by 5kg', $1)`,
      [operatorId],
    );
    expect((await db.query(`select * from public.tickets`)).rows).toHaveLength(1);

    // Document registry blocks unsafe path traversal even for super admin
    await actAsAuthenticated(db, superAdminId);
    await expect(
      db.query(
        `insert into public.documents (bucket_id, object_path, original_filename, mime_type, size_bytes, entity_type)
         values ('export-trade-docs', '../etc/passwd', 'passwd', 'application/pdf', 100, 'export_shipment')`,
      ),
    ).rejects.toThrow();

    await db.query(
      `insert into public.export_shipments (shipment_reference, nxp_number, currency_code)
       values ('EXP-2026-001', 'NXP-99881', 'USD')`,
    );
    expect((await db.query(`select * from public.export_shipments`)).rows).toHaveLength(1);
  });
});
