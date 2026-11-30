import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  actAsAnon,
  actAsAuthenticatedWithClaims,
  actAsSuperuser,
  createTestDatabase,
  expectDbError,
  migrationFiles,
  queryRows,
  seedUser,
  type TestDatabase,
} from "../helpers/pglite";

const APPROVED_PRIVILEGED_ROLES = [
  "super_administrator",
  "system_administrator",
  "managing_director",
  "general_manager",
  "finance_manager",
  "treasury_officer",
] as const;

/**
 * Wave 1G — Independent PostgreSQL/PGlite Security Acceptance Suite.
 * Verification-only supporting evidence for Track A (real PostgreSQL remains required
 * for full Track A acceptance per Wave 1G Section 5).
 */
describe("Wave 1G — Independent Database Security Acceptance (PGlite Supporting Evidence)", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });

  afterAll(async () => {
    await db.close();
  });

  it("A1: migrations 0001..0088 have zero numbering gaps/duplicates, 100% RLS, 0 PUBLIC/anon SECURITY DEFINER, 0 unpinned search_path", async () => {
    const files = migrationFiles();
    expect(files.length).toBe(88);
    expect(files[0]).toMatch(/^0001_/);
    expect(files[files.length - 1]).toBe("0088_wave1f_security_remediation.sql");

    for (let i = 0; i < 88; i++) {
      expect(Number(files[i]!.slice(0, 4))).toBe(i + 1);
    }

    await actAsSuperuser(db);

    const noRls = await queryRows<{ relname: string }>(
      db,
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(noRls).toEqual([]);

    const pubAnon = await queryRows<{ schema: string; name: string }>(
      db,
      `select n.nspname as schema, p.proname as name
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where p.prosecdef and n.nspname in ('public', 'private')
         and (has_function_privilege('public', p.oid, 'EXECUTE')
           or has_function_privilege('anon', p.oid, 'EXECUTE'))`,
    );
    expect(pubAnon).toEqual([]);

    const unpinned = await queryRows<{ schema: string; name: string }>(
      db,
      `select n.nspname as schema, p.proname as name
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where p.prosecdef and n.nspname in ('public', 'private')
         and not exists (
           select 1 from unnest(coalesce(p.proconfig, array[]::text[])) c
           where c like 'search_path=%'
         )`,
    );
    expect(unpinned).toEqual([]);
  });

  it("A2: direct invocation of privileged internal SECURITY DEFINER functions fails for anon, factory_operator, and AAL2 super_administrator, succeeds only for service_role", async () => {
    await actAsSuperuser(db);
    const op = await seedUser(db, {
      email: "w1g-a2-op@local.test",
      roleCodes: ["factory_operator"],
    });
    const admin = await seedUser(db, {
      email: "w1g-a2-admin@local.test",
      roleCodes: ["super_administrator"],
    });

    const blockedCalls = [
      `select private.seed_role_permissions('factory_operator', array['access.roles.assign']::text[])`,
      `select private.notify_permission_holders('access.accounts.view', 't', 't', 't', 'b', 'e', null, '/x', 'info')`,
      `select private.recalculate_production_batch_totals('00000000-0000-0000-0000-000000000000'::uuid)`,
      `select * from public.admin_revoke_user_sessions('${op.id}'::uuid)`,
    ];

    // anon denied
    await actAsAnon(db);
    for (const sql of blockedCalls) {
      expect(await expectDbError(db, sql)).toMatch(/permission denied/i);
    }

    // factory_operator denied & cannot escalate
    const nowSec = Math.floor(Date.now() / 1000) + 5;
    await actAsAuthenticatedWithClaims(db, op.id, { iat: nowSec, aal: "aal1" });
    for (const sql of blockedCalls) {
      expect(await expectDbError(db, sql)).toMatch(/permission denied/i);
    }
    const escalated = await queryRows<{ ok: boolean }>(
      db,
      `select private.has_permission('access.roles.assign') as ok`,
    );
    expect(escalated[0]?.ok).toBe(false);

    // Even AAL2 super_administrator denied
    await actAsAuthenticatedWithClaims(db, admin.id, { iat: nowSec, aal: "aal2" });
    for (const sql of blockedCalls) {
      expect(await expectDbError(db, sql)).toMatch(/permission denied/i);
    }

    // service_role allowed on admin_revoke_user_sessions
    await actAsSuperuser(db);
    await db.exec(`set role service_role`);
    const revoked = await queryRows<{ deleted_sessions: number; deleted_refresh_tokens: number }>(
      db,
      `select * from public.admin_revoke_user_sessions('${op.id}'::uuid)`,
    );
    expect(revoked.length).toBe(1);
    await actAsSuperuser(db);
  });

  it("A3: all 6 AD-03 roles require MFA, block operational tables at AAL1, allow own-role read at AAL1, allow AAL2, and enforce exact +1s JWT iat boundary", async () => {
    await actAsSuperuser(db);

    const mfaRoles = await queryRows<{ code: string }>(
      db,
      `select code from public.roles where requires_mfa = true order by code`,
    );
    expect(mfaRoles.map((r) => r.code).sort()).toEqual([...APPROVED_PRIVILEGED_ROLES].sort());

    await db.exec(
      `insert into public.departments (name, code) values ('W1G Probe Dept', 'W1G-PROBE') on conflict (code) do nothing`,
    );

    const nowSec = Math.floor(Date.now() / 1000) + 5;

    for (const roleCode of APPROVED_PRIVILEGED_ROLES) {
      await actAsSuperuser(db);
      const u = await seedUser(db, {
        email: `w1g-mfa-${roleCode}@local.test`,
        roleCodes: [roleCode],
      });

      await actAsAuthenticatedWithClaims(db, u.id, { iat: nowSec, aal: "aal1" });
      const aal1Principal = await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`);
      expect(aal1Principal[0]?.ok).toBe(false);

      const aal1Roles = await queryRows<{ code: string; requires_mfa: boolean }>(
        db,
        `select code, requires_mfa from public.roles`,
      );
      expect(aal1Roles).toEqual([{ code: roleCode, requires_mfa: true }]);

      const aal1Depts = await queryRows<{ id: string }>(db, `select id from public.departments`);
      expect(aal1Depts.length).toBe(0);

      await actAsAuthenticatedWithClaims(db, u.id, { iat: nowSec, aal: "aal2" });
      const aal2Principal = await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`);
      expect(aal2Principal[0]?.ok).toBe(true);
    }

    // Exact +1s clock-skew boundary & missing/malformed iat
    await actAsSuperuser(db);
    const cutoffSec = nowSec + 10;
    const boundary = await seedUser(db, {
      email: "w1g-boundary@local.test",
      roleCodes: ["factory_operator"],
    });
    await db.exec(
      `update public.profiles set sessions_valid_after = to_timestamp(${cutoffSec}) where id = '${boundary.id}'`,
    );

    await actAsAuthenticatedWithClaims(db, boundary.id, { iat: cutoffSec - 1, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`))[0]?.ok).toBe(false);

    await actAsAuthenticatedWithClaims(db, boundary.id, { iat: cutoffSec, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`))[0]?.ok).toBe(true);

    await actAsAuthenticatedWithClaims(db, boundary.id, { iat: cutoffSec + 1, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`))[0]?.ok).toBe(true);

    // Missing iat
    await actAsAuthenticatedWithClaims(db, boundary.id, { iat: null, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`))[0]?.ok).toBe(false);

    // Non-numeric iat
    await actAsSuperuser(db);
    await db.exec(`
      select set_config('request.jwt.claim.sub', '${boundary.id}', false);
      select set_config('request.jwt.claims', '{"sub":"${boundary.id}","iat":"bad","aal":"aal1"}', false);
      set role authenticated;
    `);
    expect((await queryRows<{ ok: boolean }>(db, `select private.is_active_principal() as ok`))[0]?.ok).toBe(false);
    await actAsSuperuser(db);
  });

  it("A4: terminated employee with prior JWT is denied user_roles, notifications, account_activity, approval_limits, employees, documents, and profile updates; documents W1G-002 profiles_select residual", async () => {
    await actAsSuperuser(db);
    const dept = await queryRows<{ id: string }>(
      db,
      `insert into public.departments (name, code) values ('W1G Term Dept', 'W1G-TERM') returning id`,
    );
    const u = await seedUser(db, {
      email: "w1g-amina@local.test",
      roleCodes: ["logistics_officer"],
      departmentId: dept[0]!.id,
    });
    const empId = u.employeeId!;

    await db.exec(`
      insert into public.notifications (recipient_profile_id, module, event_type, title, body, severity)
        values ('${u.id}', 'procurement', 'test', 'Prior Notice', 'Body', 'info');
      insert into public.account_activity (user_id, activity_type, description)
        values ('${u.id}', 'activated', 'Activated');
      insert into public.documents (bucket_id, object_path, original_filename, mime_type, size_bytes, entity_type, uploaded_by)
        values ('operational-docs', 'w1g/a4-doc.pdf', 'a4-doc.pdf', 'application/pdf', 512, 'dispatch', '${u.id}');
    `);

    const priorIat = Math.floor(Date.now() / 1000) - 5;

    // Terminate employee
    await db.exec(`update public.employees set employment_status = 'terminated' where id = '${empId}'`);

    const profAfter = await queryRows<{ account_status: string }>(
      db,
      `select account_status from public.profiles where id = '${u.id}'`,
    );
    expect(profAfter[0]?.account_status).toBe("deactivated");

    // Re-test with previously issued JWT
    await actAsAuthenticatedWithClaims(db, u.id, { iat: priorIat, aal: "aal1" });
    expect((await queryRows(db, `select id from public.user_roles`)).length).toBe(0);
    expect((await queryRows(db, `select id from public.notifications`)).length).toBe(0);
    expect((await queryRows(db, `select id from public.account_activity`)).length).toBe(0);
    expect((await queryRows(db, `select id from public.approval_limits`)).length).toBe(0);
    expect((await queryRows(db, `select id from public.employees`)).length).toBe(0);
    expect((await queryRows(db, `select id from public.documents`)).length).toBe(0);

    const upd = await queryRows(
      db,
      `update public.profiles set display_name = 'TAMPERED' where id = '${u.id}' returning id`,
    );
    expect(upd.length).toBe(0);

    // W1G-002 honest observation: profiles_select currently returns own profile row for status UI
    const ownProf = await queryRows<{ id: string }>(
      db,
      `select id from public.profiles where id = '${u.id}'`,
    );
    expect(ownProf.length).toBe(1);
    await actAsSuperuser(db);
  });

  it("A5: 7-scope RBAC enforces LOCATION, WAREHOUSE, ENTITY, DEPARTMENT + revoked/missing assignments at PostgreSQL RLS", async () => {
    await actAsSuperuser(db);

    const deptA = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.departments (name, code) values ('W1G Dept A', 'W1G-DA') returning id`,
      )
    )[0]!.id;
    const deptB = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.departments (name, code) values ('W1G Dept B', 'W1G-DB') returning id`,
      )
    )[0]!.id;
    const siteA = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.sites (site_code, name, country) values ('W1G-SA', 'W1G Site A', 'NG') returning id`,
      )
    )[0]!.id;
    const siteB = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.sites (site_code, name, country) values ('W1G-SB', 'W1G Site B', 'NG') returning id`,
      )
    )[0]!.id;
    const whA = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.warehouses (warehouse_code, name, site_id, warehouse_type) values ('W1G-WHA', 'W1G WH A', '${siteA}', 'general_storage') returning id`,
      )
    )[0]!.id;
    await queryRows<{ id: string }>(
      db,
      `insert into public.warehouses (warehouse_code, name, site_id, warehouse_type) values ('W1G-WHB', 'W1G WH B', '${siteB}', 'general_storage') returning id`,
    );
    const shipA = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.export_shipments (shipment_reference, status) values ('W1G-EXP-A', 'draft') returning id`,
      )
    )[0]!.id;
    const shipB = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.export_shipments (shipment_reference, status) values ('W1G-EXP-B', 'draft') returning id`,
      )
    )[0]!.id;

    const locRole = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.roles (code, name, is_active) values ('w1g_loc_role', 'W1G Loc Role', true) returning id`,
      )
    )[0]!.id;
    const entRole = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.roles (code, name, is_active) values ('w1g_ent_role', 'W1G Ent Role', true) returning id`,
      )
    )[0]!.id;
    const depRole = (
      await queryRows<{ id: string }>(
        db,
        `insert into public.roles (code, name, is_active) values ('w1g_dep_role', 'W1G Dep Role', true) returning id`,
      )
    )[0]!.id;

    await db.exec(`
      insert into public.role_permissions (role_id, permission_id, scope_type)
        select '${locRole}', id, 'LOCATION' from public.permissions where code in ('master_data.sites.view', 'master_data.warehouses.view');
      insert into public.role_permissions (role_id, permission_id, scope_type)
        select '${entRole}', id, 'ENTITY' from public.permissions where code in ('export.shipment.view', 'export.shipment.manage');
      insert into public.role_permissions (role_id, permission_id, scope_type)
        select '${depRole}', id, 'DEPARTMENT' from public.permissions where code in ('employees.employee.view');
    `);

    const locUser = await seedUser(db, { email: "w1g-loc@local.test", roleCodes: ["w1g_loc_role"], withEmployee: false });
    const entUser = await seedUser(db, { email: "w1g-ent@local.test", roleCodes: ["w1g_ent_role"], withEmployee: false });
    const depUser = await seedUser(db, { email: "w1g-dep@local.test", roleCodes: ["w1g_dep_role"], departmentId: deptA });

    await db.exec(`
      insert into public.employees (employee_number, first_name, last_name, email, department_id, job_title, employment_status)
        values ('W1G-DB-1', 'DeptB', 'Staff', 'w1g-db@local.test', '${deptB}', 'Staff', 'active');
      insert into public.user_scope_assignments (user_id, scope_type, site_id, is_active)
        values ('${locUser.id}', 'LOCATION', '${siteA}', true);
      insert into public.user_scope_assignments (user_id, scope_type, entity_type, entity_id, is_active)
        values ('${entUser.id}', 'ENTITY', 'export_shipment', '${shipA}', true);
    `);

    const nowSec = Math.floor(Date.now() / 1000) + 5;

    // LOCATION scope positive + cross-site isolation + revocation
    await actAsAuthenticatedWithClaims(db, locUser.id, { iat: nowSec, aal: "aal1" });
    expect((await queryRows<{ id: string }>(db, `select id from public.sites`)).map((r) => r.id)).toEqual([siteA]);
    expect((await queryRows<{ id: string }>(db, `select id from public.warehouses`)).map((r) => r.id)).toEqual([whA]);

    await actAsSuperuser(db);
    await db.exec(`update public.user_scope_assignments set is_active = false where user_id = '${locUser.id}'`);
    await actAsAuthenticatedWithClaims(db, locUser.id, { iat: nowSec, aal: "aal1" });
    expect((await queryRows(db, `select id from public.sites`)).length).toBe(0);
    expect((await queryRows(db, `select id from public.warehouses`)).length).toBe(0);

    // ENTITY scope read + write + cross-entity denial
    await actAsAuthenticatedWithClaims(db, entUser.id, { iat: nowSec, aal: "aal1" });
    expect((await queryRows<{ id: string }>(db, `select id from public.export_shipments`)).map((r) => r.id)).toEqual([
      shipA,
    ]);
    expect(
      (await queryRows(db, `update public.export_shipments set notes = 'ok' where id = '${shipA}' returning id`)).length,
    ).toBe(1);
    expect(
      (await queryRows(db, `update public.export_shipments set notes = 'bad' where id = '${shipB}' returning id`))
        .length,
    ).toBe(0);

    // DEPARTMENT scope isolation
    await actAsAuthenticatedWithClaims(db, depUser.id, { iat: nowSec, aal: "aal1" });
    const deptEmps = await queryRows<{ id: string }>(
      db,
      `select id from public.employees where department_id in ('${deptA}', '${deptB}')`,
    );
    expect(deptEmps.map((r) => r.id)).toEqual([depUser.employeeId]);
    await actAsSuperuser(db);
  });

  it("A6 & A7: check_rate_limit is service_role-only & atomic; procurement_notify_approvers rejects anon, unauthorized, and cross-module calls", async () => {
    await actAsSuperuser(db);
    const op = await seedUser(db, {
      email: "w1g-a7-op@local.test",
      roleCodes: ["factory_operator"],
    });
    const proc = await seedUser(db, {
      email: "w1g-a7-proc@local.test",
      roleCodes: ["procurement_officer"],
    });
    const nowSec = Math.floor(Date.now() / 1000) + 5;

    // A6: authenticated cannot invoke check_rate_limit
    await actAsAuthenticatedWithClaims(db, op.id, { iat: nowSec, aal: "aal1" });
    expect(await expectDbError(db, `select * from public.check_rate_limit('w1g:unauth', 2, 60)`)).toMatch(
      /permission denied/i,
    );

    // A6: service_role atomic counter
    await actAsSuperuser(db);
    await db.exec(`set role service_role`);
    const r1 = await queryRows<{ allowed: boolean; retry_after_seconds: number }>(
      db,
      `select * from public.check_rate_limit('w1g:login:atomic', 2, 60)`,
    );
    const r2 = await queryRows<{ allowed: boolean; retry_after_seconds: number }>(
      db,
      `select * from public.check_rate_limit('w1g:login:atomic', 2, 60)`,
    );
    const r3 = await queryRows<{ allowed: boolean; retry_after_seconds: number }>(
      db,
      `select * from public.check_rate_limit('w1g:login:atomic', 2, 60)`,
    );
    expect(r1[0]?.allowed).toBe(true);
    expect(r2[0]?.allowed).toBe(true);
    expect(r3[0]?.allowed).toBe(false);
    expect(r3[0]?.retry_after_seconds).toBeGreaterThan(0);

    // A7: anon denied
    await actAsAnon(db);
    expect(
      await expectDbError(
        db,
        `select public.procurement_notify_approvers('procurement.requisition.approve', 't', 'b', 'pr', null, '/x')`,
      ),
    ).toMatch(/permission denied/i);

    // A7: factory_operator denied
    await actAsAuthenticatedWithClaims(db, op.id, { iat: nowSec, aal: "aal1" });
    expect(
      await expectDbError(
        db,
        `select public.procurement_notify_approvers('procurement.requisition.approve', 't', 'b', 'pr', null, '/x')`,
      ),
    ).toMatch(/insufficient procurement workflow permission/i);

    // A7: procurement_officer allowed for procurement.*, denied for access.*
    await actAsAuthenticatedWithClaims(db, proc.id, { iat: nowSec, aal: "aal1" });
    const ok = await queryRows<{ cnt: number }>(
      db,
      `select public.procurement_notify_approvers('procurement.requisition.approve', 'PR Pending Review', 'Requisition requires approval', 'pr', null, '/procurement') as cnt`,
    );
    expect(typeof ok[0]?.cnt).toBe("number");
    expect(
      await expectDbError(
        db,
        `select public.procurement_notify_approvers('access.accounts.view', 'Spoof', 'Body', 'pr', null, '/x')`,
      ),
    ).toMatch(/procurement\.\* permissions/i);
    await actAsSuperuser(db);
  });
});
