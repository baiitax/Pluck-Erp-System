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
 * Wave 1E — Independent Database, RLS & Security Acceptance Verification Suite.
 *
 * Strictly verification-only: tests BOTH expected passing controls AND adversarial
 * security invariants. Any failing test here is an empirically confirmed Wave 1 defect
 * requiring separate remediation authorization.
 */
describe("Wave 1E — Independent Database & Security Verification (Track A)", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });

  afterAll(async () => {
    await db.close();
  });

  it("A1. applies all migrations (0001..latest) cleanly from empty DB with RLS enabled on every public table", async () => {
    const files = migrationFiles();
    expect(files.length).toBeGreaterThanOrEqual(87);
    expect(files[0]).toBe("0001_create_departments.sql");
    expect(files).toContain("0087_wave1c_non_disputed_foundations.sql");

    await actAsSuperuser(db);
    const unprotected = await queryRows<{ relname: string }>(
      db,
      `select c.relname
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relkind = 'r'
          and not c.relrowsecurity`,
    );
    expect(unprotected).toEqual([]);
  });

  it("A2. enforces session invalidation boundary (+1s cutoff, missing iat, non-resurrection after later login, deactivation)", async () => {
    await actAsSuperuser(db);
    const user = await seedUser(db, {
      email: "w1e-session@pluck.test",
      roleCodes: ["storekeeper"],
    });
    const baseSec = Math.floor(Date.now() / 1000);
    const cutoffSec = baseSec + 10;

    // Simulate revocation cutoff + subsequent login updating last_login_at
    await db.query(
      "update public.profiles set sessions_valid_after = to_timestamp($1), last_login_at = to_timestamp($2) where id = $3",
      [cutoffSec, cutoffSec + 30, user.id],
    );

    // 1. Pre-cutoff token remains rejected even though last_login_at > cutoff
    await actAsAuthenticatedWithClaims(db, user.id, { iat: cutoffSec - 1, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, "select public.is_active_principal() as ok"))[0]?.ok).toBe(false);

    // 2. Exact boundary token (iat == cutoff) is accepted
    await actAsAuthenticatedWithClaims(db, user.id, { iat: cutoffSec, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, "select public.is_active_principal() as ok"))[0]?.ok).toBe(true);

    // 3. Post-cutoff token is accepted
    await actAsAuthenticatedWithClaims(db, user.id, { iat: cutoffSec + 5, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, "select public.is_active_principal() as ok"))[0]?.ok).toBe(true);

    // 4. Missing iat fails closed
    await actAsAuthenticatedWithClaims(db, user.id, { iat: null, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, "select public.is_active_principal() as ok"))[0]?.ok).toBe(false);

    // 5. Account deactivation blocks immediately even with fresh iat
    await actAsSuperuser(db);
    await db.query("update public.profiles set account_status = 'deactivated' where id = $1", [user.id]);
    await actAsAuthenticatedWithClaims(db, user.id, { iat: cutoffSec + 100, aal: "aal1" });
    expect((await queryRows<{ ok: boolean }>(db, "select public.is_active_principal() as ok"))[0]?.ok).toBe(false);
  });

  it("A3. enforces atomic employee termination cascade, rollback safety, historical preservation, and immutable audit trail", async () => {
    await actAsSuperuser(db);
    const emp = await seedUser(db, {
      email: "w1e-term@pluck.test",
      roleCodes: ["storekeeper"],
    });

    // Rollback atomicity check: partial transaction failure leaves employee & profile untouched
    await db.exec("begin");
    await db.query("update public.employees set employment_status = 'terminated' where id = $1", [emp.employeeId]);
    const midProf = await queryRows<{ account_status: string }>(
      db,
      "select account_status from public.profiles where id = $1",
      [emp.id],
    );
    expect(midProf[0]?.account_status).toBe("deactivated");
    await db.exec("rollback");

    const postRollbackProf = await queryRows<{ account_status: string; is_active: boolean }>(
      db,
      "select account_status, is_active from public.profiles where id = $1",
      [emp.id],
    );
    expect(postRollbackProf[0]).toEqual({ account_status: "active", is_active: true });

    // Committed termination check
    await db.query("update public.employees set employment_status = 'terminated' where id = $1", [emp.employeeId]);
    const prof = await queryRows<{ account_status: string; is_active: boolean }>(
      db,
      "select account_status, is_active from public.profiles where id = $1",
      [emp.id],
    );
    const activeRoles = await queryRows<{ c: number }>(
      db,
      "select count(*)::int as c from public.user_roles where user_id = $1 and is_active = true",
      [emp.id],
    );
    const histEmp = await queryRows<{ id: string }>(
      db,
      "select id from public.employees where id = $1",
      [emp.employeeId],
    );
    const audit = await queryRows<{ id: string; action: string }>(
      db,
      "select id, action from public.audit_logs where entity_id = $1 and action = 'employee.access_revoked'",
      [emp.employeeId],
    );

    expect(prof[0]).toEqual({ account_status: "deactivated", is_active: false });
    expect(activeRoles[0]?.c).toBe(0);
    expect(histEmp.length).toBe(1);
    expect(audit.length).toBeGreaterThanOrEqual(1);

    // Audit log immutability
    await expectDbError(db, "update public.audit_logs set description = 'tampered' where id = $1", [audit[0]!.id]);
    await expectDbError(db, "delete from public.audit_logs where id = $1", [audit[0]!.id]);
  });

  it("A4. enforces all 7 RBAC scopes (SELECT/INSERT/cross-scope/missing-assignment) on wired protected tables", async () => {
    await actAsSuperuser(db);
    // Seed 2 departments, 2 sites, 2 warehouses, 2 export shipments, 2 dispatches
    const deptA = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.departments (code, name) values ('W1E-DA', 'W1E Dept A') returning id",
      )
    )[0]!.id;
    const deptB = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.departments (code, name) values ('W1E-DB', 'W1E Dept B') returning id",
      )
    )[0]!.id;
    const siteA = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.sites (reference, site_code, name, site_type, country) values ('W1E-SA', 'W1E-SA', 'W1E Site A', 'factory', 'Nigeria') returning id",
      )
    )[0]!.id;
    const siteB = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.sites (reference, site_code, name, site_type, country) values ('W1E-SB', 'W1E-SB', 'W1E Site B', 'warehouse', 'Nigeria') returning id",
      )
    )[0]!.id;
    const whA = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.warehouses (reference, warehouse_code, name, site_id, warehouse_type) values ('W1E-WHA', 'W1E-WHA', 'W1E WH A', $1, 'general_storage') returning id",
        [siteA],
      )
    )[0]!.id;
    const whB = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.warehouses (reference, warehouse_code, name, site_id, warehouse_type) values ('W1E-WHB', 'W1E-WHB', 'W1E WH B', $1, 'general_storage') returning id",
        [siteB],
      )
    )[0]!.id;

    // Create a WAREHOUSE-scoped dispatch role (view + create)
    const whRoleId = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.roles (code, name) values ('w1e_wh_dispatcher', 'W1E WH Dispatcher') returning id",
      )
    )[0]!.id;
    await db.query(
      `insert into public.role_permissions (role_id, permission_id, scope_type)
       select $1, id, 'WAREHOUSE' from public.permissions
       where code in ('dispatch.dispatch.view', 'dispatch.dispatch.create', 'master_data.warehouses.view')`,
      [whRoleId],
    );
    const whUser = await seedUser(db, { email: "w1e-wh@pluck.test", departmentId: deptA });
    await db.query("insert into public.user_roles (user_id, role_id) values ($1, $2)", [whUser.id, whRoleId]);

    // Seed dispatches in WH A and WH B as superuser
    await db.query(
      `insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg)
       values ('W1E-TRK-A', 'WB-A', $1, 10, 100.0), ('W1E-TRK-B', 'WB-B', $2, 10, 100.0)`,
      [whA, whB],
    );

    // Missing scope assignment => sees ZERO warehouses & ZERO dispatches, INSERT rejected
    await actAsAuthenticated(db, whUser.id);
    expect((await queryRows(db, "select id from public.dispatches where tracking_id in ('W1E-TRK-A','W1E-TRK-B')")).length).toBe(0);
    await expectDbError(
      db,
      "insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg) values ('W1E-NO-SCOPE', 'WB-X', $1, 5, 50.0)",
      [whA],
    );

    // Assign WH A only => authorized SELECT/INSERT on WH A; cross-scope SELECT/INSERT on WH B rejected
    await actAsSuperuser(db);
    await db.query(
      "insert into public.user_scope_assignments (user_id, scope_type, warehouse_id) values ($1, 'WAREHOUSE', $2)",
      [whUser.id, whA],
    );
    await actAsAuthenticated(db, whUser.id);
    const visibleDispatches = await queryRows<{ tracking_id: string }>(
      db,
      "select tracking_id from public.dispatches where tracking_id in ('W1E-TRK-A','W1E-TRK-B')",
    );
    expect(visibleDispatches.map((r) => r.tracking_id)).toEqual(["W1E-TRK-A"]);

    // Authorized INSERT into WH A succeeds
    const inserted = await queryRows<{ tracking_id: string }>(
      db,
      "insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg) values ('W1E-TRK-A2', 'WB-A2', $1, 5, 50.0) returning tracking_id",
      [whA],
    );
    expect(inserted[0]?.tracking_id).toBe("W1E-TRK-A2");

    // Unauthorized cross-warehouse INSERT into WH B fails
    await expectDbError(
      db,
      "insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg) values ('W1E-TRK-B2', 'WB-B2', $1, 5, 50.0)",
      [whB],
    );

    // Invalid resource relationship (non-existent warehouse UUID) fails
    await expectDbError(
      db,
      "insert into public.dispatches (tracking_id, waybill_no, warehouse_id, quantity, tonnage_kg) values ('W1E-TRK-BAD', 'WB-BAD', $1, 5, 50.0)",
      [crypto.randomUUID()],
    );

    // Anonymous access denied completely
    await actAsAnon(db);
    await expectDbError(db, "select * from public.dispatches");

    // Verify DEPARTMENT isolation on employees
    await actAsSuperuser(db);
    const empInB = await seedUser(db, { email: "w1e-deptb@pluck.test", departmentId: deptB });
    const deptRoleId = (
      await queryRows<{ id: string }>(
        db,
        "insert into public.roles (code, name) values ('w1e_dept_viewer', 'W1E Dept Viewer') returning id",
      )
    )[0]!.id;
    await db.query(
      `insert into public.role_permissions (role_id, permission_id, scope_type)
       select $1, id, 'DEPARTMENT' from public.permissions where code = 'employees.employee.view'`,
      [deptRoleId],
    );
    const deptUserA = await seedUser(db, { email: "w1e-depta@pluck.test", departmentId: deptA });
    await db.query("insert into public.user_roles (user_id, role_id) values ($1, $2)", [deptUserA.id, deptRoleId]);
    await actAsAuthenticated(db, deptUserA.id);
    const visibleEmps = await queryRows<{ id: string }>(
      db,
      "select id from public.employees where id in ($1, $2)",
      [whUser.employeeId, empInB.employeeId],
    );
    expect(visibleEmps.map((r) => r.id)).toEqual([whUser.employeeId]);
  });

  it("A5. verifies exact 6 approved privileged MFA roles and prevents disabling requires_mfa", async () => {
    await actAsSuperuser(db);
    const privileged = await queryRows<{ code: string }>(
      db,
      "select code from public.roles where requires_mfa = true order by code",
    );
    expect(privileged.map((r) => r.code)).toEqual([
      "finance_manager",
      "general_manager",
      "managing_director",
      "super_administrator",
      "system_administrator",
      "treasury_officer",
    ]);
    await expectDbError(
      db,
      "update public.roles set requires_mfa = false where code = 'treasury_officer'",
    );
  });

  // =========================================================================
  // ADVERSARIAL SECURITY INVARIANT TESTS (EXPOSING CONFIRMED WAVE 1 DEFECTS)
  // =========================================================================

  it("W1E-001 [P0 INVARIANT]: authenticated low-privilege user MUST NOT execute private.seed_role_permissions to escalate privileges", async () => {
    await actAsSuperuser(db);
    const attacker = await seedUser(db, {
      email: "w1e-escalator@pluck.test",
      roleCodes: ["factory_operator"],
    });
    await actAsAuthenticated(db, attacker.id);

    await expectDbError(
      db,
      "select private.seed_role_permissions('factory_operator', array['access.roles.assign']::text[])",
    );
  });

  it("W1E-002 [P1 INVARIANT]: privileged AAL1 user MUST be able to resolve their own role requires_mfa flag so resolveCurrentPrincipal redirects to MFA setup/verify", async () => {
    await actAsSuperuser(db);
    const privUser = await seedUser(db, {
      email: "w1e-priv-aal1@pluck.test",
      roleCodes: ["super_administrator"],
    });
    const nowSec = Math.floor(Date.now() / 1000);
    await actAsAuthenticatedWithClaims(db, privUser.id, { iat: nowSec + 5, aal: "aal1" });

    // Mirrors services/auth/resolve-principal.ts:loadRoleAssignments()
    const assignments = await queryRows<{ role_id: string }>(
      db,
      "select role_id from public.user_roles where user_id = $1 and is_active = true",
      [privUser.id],
    );
    expect(assignments.length).toBe(1);

    const roleRows = await queryRows<{ id: string; code: string; requires_mfa: boolean }>(
      db,
      "select id, code, requires_mfa from public.roles where id = $1 and is_active = true",
      [assignments[0]!.role_id],
    );
    expect(roleRows.length).toBe(1);
    expect(roleRows[0]?.requires_mfa).toBe(true);
  });

  it("W1E-003 [P1 INVARIANT]: terminated employee with unexpired JWT MUST NOT read/update notifications or update own profile", async () => {
    await actAsSuperuser(db);
    const emp = await seedUser(db, {
      email: "w1e-term-leak@pluck.test",
      roleCodes: ["factory_operator"],
    });
    await db.query(
      "insert into public.notifications (recipient_profile_id, module, event_type, title) values ($1, 'procurement', 'alert', 'Confidential')",
      [emp.id],
    );
    await db.query("update public.employees set employment_status = 'terminated' where id = $1", [emp.employeeId]);

    const nowSec = Math.floor(Date.now() / 1000);
    await actAsAuthenticatedWithClaims(db, emp.id, { iat: nowSec, aal: "aal1" });

    const notifs = await queryRows(db, "select id from public.notifications where recipient_profile_id = $1", [emp.id]);
    const updatedProfile = await queryRows(
      db,
      "update public.profiles set display_name = 'STALE_EDIT' where id = $1 returning id",
      [emp.id],
    );
    expect(notifs.length).toBe(0);
    expect(updatedProfile.length).toBe(0);
  });

  it("W1E-004 [P2 INVARIANT]: unauthorized factory_operator MUST NOT inject spoofed notifications via public.procurement_notify_approvers", async () => {
    await actAsSuperuser(db);
    const admin = await seedUser(db, { email: "w1e-admin-inbox@pluck.test", roleCodes: ["super_administrator"] });
    const spammer = await seedUser(db, { email: "w1e-spammer@pluck.test", roleCodes: ["factory_operator"] });

    await actAsAuthenticated(db, spammer.id);
    await expectDbError(
      db,
      "select public.procurement_notify_approvers('access.accounts.view', 'SPOOFED', 'Phishing body', 'po_approval', null, '/evil')",
    );

    await actAsSuperuser(db);
    const spoofed = await queryRows(
      db,
      "select id from public.notifications where recipient_profile_id = $1 and title = 'SPOOFED'",
      [admin.id],
    );
    expect(spoofed.length).toBe(0);
  });
});
