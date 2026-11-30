import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  actAsAnon,
  actAsAuthenticated,
  actAsAuthenticatedWithClaims,
  actAsSuperuser,
  createTestDatabase,
  expectDbError,
  migrationFiles,
  queryRows,
  seedUser,
  type TestDatabase,
} from "../helpers/pglite";

/**
 * Wave 1F — Database & RLS Security Remediation Regression Suite.
 * Covers W1E-001, W1E-002, W1E-003, W1E-004, W1E-005 (DB RPC), W1E-007, W1E-009 (DB), W1E-011.
 */
describe("Wave 1F — Database Security Remediation Regression Suite (0088)", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });

  afterAll(async () => {
    await db.close();
  });

  it("includes migration 0088 and maintains 0 PUBLIC/anon EXECUTE on all SECURITY DEFINER functions", async () => {
    expect(migrationFiles()).toContain("0088_wave1f_security_remediation.sql");
    await actAsSuperuser(db);
    const bad = await queryRows<{ name: string }>(
      db,
      `select n.nspname || '.' || p.proname as name
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where p.prosecdef = true
          and n.nspname in ('public', 'private')
          and (
            has_function_privilege('public', p.oid, 'EXECUTE')
            or has_function_privilege('anon', p.oid, 'EXECUTE')
            or not exists (
              select 1 from unnest(coalesce(p.proconfig, array[]::text[])) cfg
              where cfg like 'search_path=%'
            )
          )`,
    );
    expect(bad).toEqual([]);
  });

  it("W1E-001 [P0]: blocks authenticated users from executing internal private mutation/seed helpers", async () => {
    await actAsSuperuser(db);
    const low = await seedUser(db, { email: "w1f-low@pluck.test", roleCodes: ["factory_operator"] });
    await actAsAuthenticated(db, low.id);

    await expectDbError(
      db,
      "select private.seed_role_permissions('factory_operator', array['access.roles.assign']::text[])",
    );
    await expectDbError(
      db,
      "select private.notify_permission_holders('access.accounts.view', 'sec', 'phish', 'Fake', 'Body', null, null, null, 'critical')",
    );
    await expectDbError(
      db,
      "select private.recalculate_production_batch_totals($1)",
      [crypto.randomUUID()],
    );
  });

  it("W1E-002 [P1]: AAL1 privileged user resolves ONLY own active role (requires_mfa=true) while operational data stays blocked", async () => {
    await actAsSuperuser(db);
    const priv = await seedUser(db, { email: "w1f-priv-aal1@pluck.test", roleCodes: ["finance_manager"] });
    const nowSec = Math.floor(Date.now() / 1000);

    await actAsAuthenticatedWithClaims(db, priv.id, { iat: nowSec + 5, aal: "aal1" });
    const roles = await queryRows<{ code: string; requires_mfa: boolean }>(
      db,
      "select code, requires_mfa from public.roles",
    );
    expect(roles).toEqual([{ code: "finance_manager", requires_mfa: true }]);

    // Operational tables MUST still be blocked at AAL1!
    const depts = await queryRows(db, "select id from public.departments");
    expect(depts.length).toBe(0);
    expect((await queryRows<{ ok: boolean }>(db, "select public.is_active_principal() as ok"))[0]?.ok).toBe(false);

    // Revoked AAL1 privileged user must see ZERO roles
    await actAsSuperuser(db);
    await db.query("update public.profiles set sessions_valid_after = to_timestamp($1) where id = $2", [
      nowSec + 60,
      priv.id,
    ]);
    await actAsAuthenticatedWithClaims(db, priv.id, { iat: nowSec + 5, aal: "aal1" });
    const rolesAfterRevoke = await queryRows(db, "select code from public.roles");
    expect(rolesAfterRevoke).toEqual([]);
  });

  it("W1E-003 [P1]: revoked/terminated users cannot read/update notifications, profiles, user_roles, account_activity, or approval_limits", async () => {
    await actAsSuperuser(db);
    const emp = await seedUser(db, { email: "w1f-term-lock@pluck.test", roleCodes: ["storekeeper"] });
    await db.query(
      "insert into public.notifications (recipient_profile_id, module, event_type, title) values ($1, 'procurement', 'alert', 'Secret')",
      [emp.id],
    );
    await db.query(
      "insert into public.account_activity (user_id, activity_type, description) values ($1, 'activated', 'Account activated')",
      [emp.id],
    );
    await db.query("update public.employees set employment_status = 'terminated' where id = $1", [emp.employeeId]);

    const nowSec = Math.floor(Date.now() / 1000);
    await actAsAuthenticatedWithClaims(db, emp.id, { iat: nowSec, aal: "aal1" });

    expect((await queryRows(db, "select id from public.notifications")).length).toBe(0);
    expect((await queryRows(db, "update public.notifications set read_at = now() returning id")).length).toBe(0);
    expect((await queryRows(db, "update public.profiles set display_name = 'NOPE' where id = $1 returning id", [emp.id])).length).toBe(0);
    expect((await queryRows(db, "select id from public.user_roles")).length).toBe(0);
    expect((await queryRows(db, "select id from public.account_activity")).length).toBe(0);
    expect((await queryRows(db, "select id from public.approval_limits")).length).toBe(0);
  });

  it("W1E-004 [P2]: restricts public.procurement_notify_approvers to authorized procurement callers targeting procurement.* only", async () => {
    await actAsSuperuser(db);
    const admin = await seedUser(db, { email: "w1f-admin-n@pluck.test", roleCodes: ["super_administrator"] });
    const op = await seedUser(db, { email: "w1f-op-n@pluck.test", roleCodes: ["factory_operator"] });
    const buyer = await seedUser(db, { email: "w1f-buyer-n@pluck.test", roleCodes: ["procurement_officer"] });

    // Unauthorized caller rejected
    await actAsAuthenticated(db, op.id);
    await expectDbError(
      db,
      "select public.procurement_notify_approvers('procurement.requisition.approve', 'Fake', 'Body', 'requisition', null, '/x')",
    );

    // Authorized procurement caller targeting non-procurement permission rejected
    await actAsAuthenticated(db, buyer.id);
    await expectDbError(
      db,
      "select public.procurement_notify_approvers('access.accounts.view', 'Fake', 'Body', 'requisition', null, '/x')",
    );

    // Authorized procurement caller targeting legitimate procurement.* succeeds
    const count = await queryRows<{ c: number }>(
      db,
      "select public.procurement_notify_approvers('procurement.requisition.approve', 'PR Submitted', 'Review PR-1', 'requisition', null, '/procurement/requisitions') as c",
    );
    expect(count[0]?.c).toBeGreaterThanOrEqual(1);
    expect(admin.id).toBeTruthy();
  });

  it("W1E-005 [P1 DB]: restricts public.admin_revoke_user_sessions strictly to service_role and clears auth.sessions/refresh_tokens", async () => {
    await actAsSuperuser(db);
    const target = await seedUser(db, { email: "w1f-revoke-rpc@pluck.test", roleCodes: ["storekeeper"] });

    // Authenticated and anon MUST be denied
    await actAsAuthenticated(db, target.id);
    await expectDbError(db, "select * from public.admin_revoke_user_sessions($1)", [target.id]);
    await actAsAnon(db);
    await expectDbError(db, "select * from public.admin_revoke_user_sessions($1)", [target.id]);

    // Simulate Supabase GoTrue auth.sessions + auth.refresh_tokens tables and invoke as service_role
    await actAsSuperuser(db);
    await db.exec(`
      create table if not exists auth.sessions (id uuid primary key, user_id uuid not null);
      create table if not exists auth.refresh_tokens (id bigserial primary key, user_id text not null, token text not null);
    `);
    await db.query("insert into auth.sessions (id, user_id) values ($1, $2)", [crypto.randomUUID(), target.id]);
    await db.query("insert into auth.refresh_tokens (user_id, token) values ($1, 'tok-1'), ($1, 'tok-2')", [target.id]);

    await db.exec("set role service_role");
    const res = await queryRows<{ deleted_sessions: number; deleted_refresh_tokens: number }>(
      db,
      "select * from public.admin_revoke_user_sessions($1)",
      [target.id],
    );
    expect(res[0]).toEqual({ deleted_sessions: 1, deleted_refresh_tokens: 2 });
    await actAsSuperuser(db);
  });

  it("W1E-007 [P2]: enforces WAREHOUSE & ENTITY scoped WRITE (UPDATE) policies and denies cross-scope writes", async () => {
    await actAsSuperuser(db);
    const site = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.sites (reference, site_code, name, site_type, country) values ('W1F-S1', 'W1F-S1', 'W1F Site', 'factory', 'Nigeria') returning id",
      )
    )[0]!.id;
    const wh1 = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.warehouses (reference, warehouse_code, name, site_id, warehouse_type) values ('W1F-W1', 'W1F-W1', 'WH 1', $1, 'general_storage') returning id",
        [site],
      )
    )[0]!.id;
    const wh2 = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.warehouses (reference, warehouse_code, name, site_id, warehouse_type) values ('W1F-W2', 'W1F-W2', 'WH 2', $1, 'general_storage') returning id",
        [site],
      )
    )[0]!.id;

    const d1 = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg) values ('W1F-D1', 'WB1', $1, 10, 50) returning id",
        [wh1],
      )
    )[0]!.id;
    const d2 = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg) values ('W1F-D2', 'WB2', $1, 10, 50) returning id",
        [wh2],
      )
    )[0]!.id;

    const whRoleId = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.roles (code, name) values ('w1f_wh_editor', 'W1F WH Editor') returning id",
      )
    )[0]!.id;
    await db.query(
      `insert into public.role_permissions (role_id, permission_id, scope_type)
       select $1, id, 'WAREHOUSE' from public.permissions
       where code in ('dispatch.dispatch.view', 'dispatch.dispatch.update')`,
      [whRoleId],
    );
    const editor = await seedUser(db, { email: "w1f-wheditor@pluck.test" });
    await db.query("insert into public.user_roles (user_id, role_id) values ($1, $2)", [editor.id, whRoleId]);
    await db.query(
      "insert into public.user_scope_assignments (user_id, scope_type, warehouse_id) values ($1, 'WAREHOUSE', $2)",
      [editor.id, wh1],
    );

    await actAsAuthenticated(db, editor.id);
    // Authorized UPDATE on WH 1 succeeds
    const upd1 = await queryRows<{ notes: string }>(
      db,
      "update public.dispatches set notes = 'Updated WH1' where id = $1 returning notes",
      [d1],
    );
    expect(upd1[0]?.notes).toBe("Updated WH1");

    // Cross-warehouse UPDATE on WH 2 blocked (0 rows updated)
    const upd2 = await queryRows<{ id: string }>(
      db,
      "update public.dispatches set notes = 'Hacked WH2' where id = $1 returning id",
      [d2],
    );
    expect(upd2.length).toBe(0);
  });

  it("W1E-009 [P2 DB]: aligns private.can_read_storage_bucket() with ENTITY-scoped public.documents grants", async () => {
    await actAsSuperuser(db);
    const shipId = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.export_shipments (shipment_reference) values ('W1F-EXP-01') returning id",
      )
    )[0]!.id;
    await db.query(
      `insert into public.documents (bucket_id, object_path, original_filename, mime_type, size_bytes, entity_type, entity_id)
       values ('export-trade-docs', 'shipments/w1f-exp-01/bl.pdf', 'bl.pdf', 'application/pdf', 1024, 'export_shipment', $1)`,
      [shipId],
    );

    const entRoleId = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.roles (code, name) values ('w1f_entity_doc_viewer', 'W1F Entity Doc Viewer') returning id",
      )
    )[0]!.id;
    await db.query(
      `insert into public.role_permissions (role_id, permission_id, scope_type)
       select $1, id, 'ENTITY' from public.permissions where code = 'documents.document.view'`,
      [entRoleId],
    );
    const viewer = await seedUser(db, { email: "w1f-entdoc@pluck.test" });
    await db.query("insert into public.user_roles (user_id, role_id) values ($1, $2)", [viewer.id, entRoleId]);
    await db.query(
      "insert into public.user_scope_assignments (user_id, scope_type, entity_type, entity_id) values ($1, 'ENTITY', 'export_shipment', $2)",
      [viewer.id, shipId],
    );

    await actAsAuthenticated(db, viewer.id);
    const allowed = await queryRows<{ ok: boolean }>(
      db,
      "select private.can_read_storage_bucket('export-trade-docs', 'shipments/w1f-exp-01/bl.pdf') as ok",
    );
    const denied = await queryRows<{ ok: boolean }>(
      db,
      "select private.can_read_storage_bucket('export-trade-docs', 'shipments/other/secret.pdf') as ok",
    );
    expect(allowed[0]?.ok).toBe(true);
    expect(denied[0]?.ok).toBe(false);
  });

  it("W1E-011 [P2]: role holding ONLY access.accounts.revoke can update sessions_valid_after without altering account_status", async () => {
    await actAsSuperuser(db);
    const revokerRoleId = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.roles (code, name) values ('w1f_revoker_only', 'W1F Revoker Only') returning id",
      )
    )[0]!.id;
    await db.query(
      `insert into public.role_permissions (role_id, permission_id, scope_type)
       select $1, id, 'GLOBAL' from public.permissions
       where code in ('access.accounts.view', 'access.accounts.revoke')`,
      [revokerRoleId],
    );
    const revoker = await seedUser(db, { email: "w1f-revoker@pluck.test" });
    await db.query("insert into public.user_roles (user_id, role_id) values ($1, $2)", [revoker.id, revokerRoleId]);
    const target = await seedUser(db, { email: "w1f-revoke-target@pluck.test", roleCodes: ["storekeeper"] });

    await actAsAuthenticated(db, revoker.id);
    const cutoff = new Date(Date.now() + 60_000).toISOString();
    const updated = await queryRows<{ sessions_valid_after: string; account_status: string }>(
      db,
      `update public.profiles
          set sessions_valid_after = $1,
              account_status = 'deactivated'
        where id = $2
        returning sessions_valid_after, account_status`,
      [cutoff, target.id],
    );
    expect(Date.parse(updated[0]!.sessions_valid_after)).toBeGreaterThan(Date.now());
    // account_status MUST remain 'active' because revoker does NOT hold access.accounts.deactivate!
    expect(updated[0]!.account_status).toBe("active");
  });
});
