import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

import {
  actAsAnon,
  actAsAuthenticated,
  actAsAuthenticatedWithClaims,
  actAsSuperuser,
  createTestDatabase,
  seedUser,
} from "../helpers/pglite";

const APPROVED_MFA_ROLES = [
  "super_administrator",
  "system_administrator",
  "managing_director",
  "general_manager",
  "finance_manager",
  "treasury_officer",
];

describe("Wave 1B — Security, Session Invalidation, Employee Access, 7-Scope RBAC & Privileged MFA", () => {
  let db: PGlite;
  let deptAId: string;
  let deptBId: string;
  let siteAId: string;
  let siteBId: string;
  let whAId: string;
  let whBId: string;
  let superAdminId: string;
  let financeMgrId: string;
  let operatorId: string;
  let auditorId: string;
  let noProfileUserId: string;

  beforeAll(async () => {
    db = await createTestDatabase();
    await actAsSuperuser(db);

    const deptA = await db.query<{ id: string }>(
      `insert into public.departments (name, code) values ('Kano Processing', 'KANO-PROC') returning id`,
    );
    const deptB = await db.query<{ id: string }>(
      `insert into public.departments (name, code) values ('Abuja Finance', 'ABJ-FIN') returning id`,
    );
    deptAId = deptA.rows[0]!.id;
    deptBId = deptB.rows[0]!.id;

    const siteA = await db.query<{ id: string }>(
      `insert into public.sites (site_code, name, country, site_type)
       values ('KANO', 'Kano Plant', 'NG', 'factory') returning id`,
    );
    const siteB = await db.query<{ id: string }>(
      `insert into public.sites (site_code, name, country, site_type)
       values ('LAGS', 'Lagos Port Depot', 'NG', 'warehouse') returning id`,
    );
    siteAId = siteA.rows[0]!.id;
    siteBId = siteB.rows[0]!.id;

    const whA = await db.query<{ id: string }>(
      `insert into public.warehouses (warehouse_code, site_id, name)
       values ('WH-KANO', $1, 'Kano Raw Store') returning id`,
      [siteAId],
    );
    const whB = await db.query<{ id: string }>(
      `insert into public.warehouses (warehouse_code, site_id, name)
       values ('WH-LAGS', $1, 'Lagos Export Bonded') returning id`,
      [siteBId],
    );
    whAId = whA.rows[0]!.id;
    whBId = whB.rows[0]!.id;

    superAdminId = (
      await seedUser(db, {
        email: "super@pluck.local",
        roleCodes: ["super_administrator"],
        departmentId: deptAId,
      })
    ).id;
    financeMgrId = (
      await seedUser(db, {
        email: "finmgr@pluck.local",
        roleCodes: ["finance_manager"],
        departmentId: deptBId,
      })
    ).id;
    operatorId = (
      await seedUser(db, {
        email: "operator@pluck.local",
        roleCodes: ["factory_operator"],
        departmentId: deptAId,
      })
    ).id;
    auditorId = (
      await seedUser(db, {
        email: "auditor@pluck.local",
        roleCodes: ["auditor"],
        departmentId: deptBId,
      })
    ).id;

    // Authenticated user in auth.users with NO ERP profile
    noProfileUserId = "99999999-9999-4999-8999-999999999999";
    await db.query(`insert into auth.users (id, email) values ($1, 'orphan@pluck.local')`, [
      noProfileUserId,
    ]);
  });

  afterAll(async () => {
    await db.close();
  });

  describe("AD-03: Mandatory MFA (AAL2) for the exact 6 approved privileged roles", () => {
    it("sets requires_mfa = true on ONLY the 6 approved privileged roles and blocks disabling it", async () => {
      await actAsSuperuser(db);
      const res = await db.query<{ code: string; requires_mfa: boolean }>(
        `select code, requires_mfa from public.roles order by code`,
      );
      const mfaTrue = res.rows.filter((r) => r.requires_mfa).map((r) => r.code).sort();
      expect(mfaTrue).toEqual([...APPROVED_MFA_ROLES].sort());

      for (const code of APPROVED_MFA_ROLES) {
        await expect(
          db.query(`update public.roles set requires_mfa = false where code = $1`, [code]),
        ).rejects.toThrow(/AD-03/);
      }
    });

    it("denies privileged roles at AAL1 (password-only) and allows them at AAL2", async () => {
      const freshIat = Math.floor(Date.now() / 1000) + 10;

      // Super administrator at AAL1 → denied!
      await actAsAuthenticatedWithClaims(db, superAdminId, { iat: freshIat, aal: "aal1" });
      expect((await db.query(`select * from public.employees`)).rows).toHaveLength(0);
      expect((await db.query(`select * from public.departments`)).rows).toHaveLength(0);

      // Finance manager at AAL1 → denied!
      await actAsAuthenticatedWithClaims(db, financeMgrId, { iat: freshIat, aal: "aal1" });
      expect((await db.query(`select * from public.departments`)).rows).toHaveLength(0);

      // Super administrator at AAL2 → allowed!
      await actAsAuthenticatedWithClaims(db, superAdminId, { iat: freshIat, aal: "aal2" });
      expect((await db.query(`select * from public.departments`)).rows.length).toBeGreaterThanOrEqual(2);
    });

    it("allows non-privileged operational roles at AAL1 on permitted tables while denying admin/audit tables", async () => {
      const freshIat = Math.floor(Date.now() / 1000) + 10;
      await actAsAuthenticatedWithClaims(db, operatorId, { iat: freshIat, aal: "aal1" });
      expect((await db.query(`select * from public.departments`)).rows.length).toBeGreaterThanOrEqual(2);
      // Denied audit logs and other employees
      expect((await db.query(`select * from public.audit_logs`)).rows).toHaveLength(0);
      expect((await db.query(`select * from public.employees`)).rows).toHaveLength(1); // own row only
    });
  });

  describe("DEF-003: Per-token JWT `iat` revocation against `profiles.sessions_valid_after`", () => {
    it("rejects revoked JWTs, rejects missing `iat`, and accepts only post-revocation tokens", async () => {
      await actAsSuperuser(db);
      const revUser = await seedUser(db, {
        email: "revoked-session@pluck.local",
        roleCodes: ["auditor"],
        departmentId: deptAId,
      });

      const oldIat = Math.floor(Date.now() / 1000) - 120;
      const revokeEpoch = Math.floor(Date.now() / 1000) - 30;
      const newIat = Math.floor(Date.now() / 1000) + 10;

      // Stamp sessions_valid_after AND simulate a newer login on device 2 (last_login_at = now)
      await db.query(
        `update public.profiles
            set sessions_valid_after = to_timestamp($2),
                last_login_at = now()
          where id = $1`,
        [revUser.id, revokeEpoch],
      );

      // Stale token from Session 1 (oldIat < revokeEpoch) MUST be denied even though last_login_at is newer!
      await actAsAuthenticatedWithClaims(db, revUser.id, { iat: oldIat, aal: "aal1" });
      expect((await db.query(`select * from public.departments`)).rows).toHaveLength(0);
      expect((await db.query(`select * from public.employees`)).rows).toHaveLength(0);

      // Missing `iat` claim MUST fail closed!
      await actAsAuthenticatedWithClaims(db, revUser.id, { iat: null, aal: "aal2" });
      expect((await db.query(`select * from public.departments`)).rows).toHaveLength(0);

      // Fresh token from Session 2 (newIat >= revokeEpoch) MUST succeed!
      await actAsAuthenticatedWithClaims(db, revUser.id, { iat: newIat, aal: "aal1" });
      expect((await db.query(`select * from public.departments`)).rows.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("DEF-004: Active employment_status enforcement & automatic termination cascade", () => {
    it("immediately cascades employee termination to profile, user_roles, sessions_valid_after, and audit_logs while preserving historical rows", async () => {
      await actAsSuperuser(db);
      const empUser = await seedUser(db, {
        email: "terminated-emp@pluck.local",
        roleCodes: ["storekeeper"],
        departmentId: deptAId,
      });

      // Confirm active before termination
      await actAsAuthenticated(db, empUser.id);
      expect((await db.query(`select * from public.departments`)).rows.length).toBeGreaterThanOrEqual(2);

      // Terminate employee record
      await actAsSuperuser(db);
      await db.query(
        `update public.employees set employment_status = 'terminated' where id = $1`,
        [empUser.employeeId],
      );

      // Profile deactivated, sessions_valid_after stamped, user_roles deactivated, audit logged
      const prof = await db.query<{ account_status: string; is_active: boolean; sessions_revoked_at: string | null }>(
        `select account_status, is_active, sessions_revoked_at from public.profiles where id = $1`,
        [empUser.id],
      );
      expect(prof.rows[0]!.account_status).toBe("deactivated");
      expect(prof.rows[0]!.is_active).toBe(false);
      expect(prof.rows[0]!.sessions_revoked_at).not.toBeNull();

      const activeRoles = await db.query<{ cnt: string }>(
        `select count(*)::text as cnt from public.user_roles where user_id = $1 and is_active = true`,
        [empUser.id],
      );
      expect(activeRoles.rows[0]!.cnt).toBe("0");

      // Historical employee & user_roles rows preserved (not hard deleted!)
      const totalRoles = await db.query<{ cnt: string }>(
        `select count(*)::text as cnt from public.user_roles where user_id = $1`,
        [empUser.id],
      );
      expect(Number(totalRoles.rows[0]!.cnt)).toBeGreaterThanOrEqual(1);

      const audit = await db.query<{ action: string }>(
        `select action from public.audit_logs where entity_id = $1 and action = 'employee.access_revoked'`,
        [empUser.employeeId],
      );
      expect(audit.rows).toHaveLength(1);

      // Terminated user gets ZERO rows even with a fresh token!
      await actAsAuthenticated(db, empUser.id);
      expect((await db.query(`select * from public.departments`)).rows).toHaveLength(0);
    });
  });

  describe("Persona isolation: anon, orphan auth user, and read-only auditor", () => {
    it("denies anon and orphan authenticated users with no ERP profile", async () => {
      await actAsAnon(db);
      await expect(db.query(`select * from public.departments`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from public.employees`)).rejects.toThrow(/permission denied/);

      await actAsAuthenticated(db, noProfileUserId);
      expect((await db.query(`select * from public.departments`)).rows).toHaveLength(0);
      expect((await db.query(`select * from public.employees`)).rows).toHaveLength(0);
    });

    it("keeps auditor strictly read-only", async () => {
      await actAsAuthenticated(db, auditorId);
      expect((await db.query(`select * from public.employees`)).rows.length).toBeGreaterThanOrEqual(3);
      await expect(
        db.query(`insert into public.departments (name, code) values ('Illegal', 'ILL-01')`),
      ).rejects.toThrow();
    });
  });

  describe("DEF-010: All 7 verified RBAC scopes enforced in PostgreSQL RLS", () => {
    it("enforces DEPARTMENT, OWN_RECORDS, ASSIGNED_RECORDS, LOCATION, WAREHOUSE, and ENTITY scopes", async () => {
      await actAsSuperuser(db);

      // Create custom scoped roles for each scope
      const mkScopedRole = async (code: string, permCode: string, scopeType: string) => {
        const r = await db.query<{ id: string }>(
          `insert into public.roles (name, code, category, is_system_role)
           values ($1, $2, 'custom', false) returning id`,
          [code, code],
        );
        await db.query(
          `insert into public.role_permissions (role_id, permission_id, scope_type)
           select $1, p.id, $3 from public.permissions p where p.code = $2`,
          [r.rows[0]!.id, permCode, scopeType],
        );
        return code;
      };

      // 1. DEPARTMENT scope on employees.employee.view
      await mkScopedRole("dept_emp_viewer", "employees.employee.view", "DEPARTMENT");
      const deptViewer = await seedUser(db, {
        email: "dept-viewer@pluck.local",
        roleCodes: ["dept_emp_viewer"],
        departmentId: deptAId,
      });
      await actAsAuthenticated(db, deptViewer.id);
      const deptEmps = await db.query<{ department_id: string }>(`select department_id from public.employees`);
      expect(deptEmps.rows.length).toBeGreaterThan(0);
      expect(deptEmps.rows.every((e) => e.department_id === deptAId)).toBe(true);

      // 2. OWN_RECORDS scope on employees.employee.view
      await actAsSuperuser(db);
      await mkScopedRole("own_emp_viewer", "employees.employee.view", "OWN_RECORDS");
      const ownViewer = await seedUser(db, {
        email: "own-viewer@pluck.local",
        roleCodes: ["own_emp_viewer"],
        departmentId: deptAId,
      });
      await actAsAuthenticated(db, ownViewer.id);
      const ownEmps = await db.query<{ id: string }>(`select id from public.employees`);
      expect(ownEmps.rows.map((r) => r.id)).toEqual([ownViewer.employeeId]);

      // 3. LOCATION scope on master_data.sites.view + warehouses
      await actAsSuperuser(db);
      await mkScopedRole("loc_site_viewer", "master_data.sites.view", "LOCATION");
      await db.query(
        `insert into public.role_permissions (role_id, permission_id, scope_type)
         select r.id, p.id, 'LOCATION'
         from public.roles r, public.permissions p
         where r.code = 'loc_site_viewer' and p.code = 'master_data.warehouses.view'`,
      );
      const locViewer = await seedUser(db, {
        email: "loc-viewer@pluck.local",
        roleCodes: ["loc_site_viewer"],
        departmentId: deptAId,
      });
      await db.query(
        `insert into public.user_scope_assignments (user_id, scope_type, site_id)
         values ($1, 'LOCATION', $2)`,
        [locViewer.id, siteAId],
      );
      await actAsAuthenticated(db, locViewer.id);
      const visibleSites = await db.query<{ id: string }>(`select id from public.sites`);
      expect(visibleSites.rows.map((r) => r.id)).toEqual([siteAId]);
      const visibleWhsByLoc = await db.query<{ id: string }>(`select id from public.warehouses`);
      expect(visibleWhsByLoc.rows.map((r) => r.id)).toEqual([whAId]);

      // 4. WAREHOUSE scope on master_data.warehouses.view
      await actAsSuperuser(db);
      await mkScopedRole("wh_viewer", "master_data.warehouses.view", "WAREHOUSE");
      const whViewer = await seedUser(db, {
        email: "wh-viewer@pluck.local",
        roleCodes: ["wh_viewer"],
        departmentId: deptBId,
      });
      await db.query(
        `insert into public.user_scope_assignments (user_id, scope_type, warehouse_id)
         values ($1, 'WAREHOUSE', $2)`,
        [whViewer.id, whBId],
      );
      await actAsAuthenticated(db, whViewer.id);
      const visibleWhs = await db.query<{ id: string }>(`select id from public.warehouses`);
      expect(visibleWhs.rows.map((r) => r.id)).toEqual([whBId]);

      // 5. ASSIGNED_RECORDS & 6. ENTITY scope helpers directly verified
      await actAsSuperuser(db);
      await mkScopedRole("assigned_qc", "quality.inspection.view", "ASSIGNED_RECORDS");
      await mkScopedRole("entity_mgr", "documents.document.view", "ENTITY");
      const assignedUser = await seedUser(db, {
        email: "assigned-qc@pluck.local",
        roleCodes: ["assigned_qc"],
        departmentId: deptAId,
      });
      const entityUser = await seedUser(db, {
        email: "entity-mgr@pluck.local",
        roleCodes: ["entity_mgr"],
        departmentId: deptAId,
      });
      const allowedEntityId = "11111111-1111-4111-8111-111111111111";
      const deniedEntityId = "22222222-2222-4222-8222-222222222222";
      await db.query(
        `insert into public.user_scope_assignments (user_id, scope_type, entity_type, entity_id)
         values ($1, 'ENTITY', 'export_shipment', $2)`,
        [entityUser.id, allowedEntityId],
      );

      await actAsAuthenticated(db, assignedUser.id);
      const ownAssigned = await db.query<{ ok: boolean }>(
        `select private.has_assigned_permission('quality.inspection.view', $1, null) as ok`,
        [assignedUser.employeeId],
      );
      const otherAssigned = await db.query<{ ok: boolean }>(
        `select private.has_assigned_permission('quality.inspection.view', $1, null) as ok`,
        [ownViewer.employeeId],
      );
      expect(ownAssigned.rows[0]!.ok).toBe(true);
      expect(otherAssigned.rows[0]!.ok).toBe(false);

      await actAsAuthenticated(db, entityUser.id);
      const okEntity = await db.query<{ ok: boolean }>(
        `select private.has_entity_permission('documents.document.view', 'export_shipment', $1) as ok`,
        [allowedEntityId],
      );
      const noEntity = await db.query<{ ok: boolean }>(
        `select private.has_entity_permission('documents.document.view', 'export_shipment', $1) as ok`,
        [deniedEntityId],
      );
      expect(okEntity.rows[0]!.ok).toBe(true);
      expect(noEntity.rows[0]!.ok).toBe(false);
    });
  });

  describe("DEF-012: Distributed PostgreSQL rate limiter & full SECURITY DEFINER audit", () => {
    it("enforces atomic rate-limit buckets in PostgreSQL and blocks direct authenticated access", async () => {
      await actAsSuperuser(db);
      const r1 = await db.query<{ allowed: boolean; retry_after_seconds: number }>(
        `select * from public.check_rate_limit('login:test@pluck.local', 2, 60)`,
      );
      const r2 = await db.query<{ allowed: boolean; retry_after_seconds: number }>(
        `select * from public.check_rate_limit('login:test@pluck.local', 2, 60)`,
      );
      const r3 = await db.query<{ allowed: boolean; retry_after_seconds: number }>(
        `select * from public.check_rate_limit('login:test@pluck.local', 2, 60)`,
      );
      expect(r1.rows[0]!.allowed).toBe(true);
      expect(r2.rows[0]!.allowed).toBe(true);
      expect(r3.rows[0]!.allowed).toBe(false);
      expect(r3.rows[0]!.retry_after_seconds).toBeGreaterThan(0);

      // Authenticated users cannot directly call rate_limit RPC or read rate_limit_buckets
      await actAsAuthenticated(db, superAdminId);
      await expect(
        db.query(`select * from public.check_rate_limit('abuse', 1, 60)`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        db.query(`select * from public.rate_limit_buckets`),
      ).rejects.toThrow(/permission denied/);
    });

    it("verifies 100% of SECURITY DEFINER functions set search_path and revoke PUBLIC/anon EXECUTE", async () => {
      await actAsSuperuser(db);
      const res = await db.query<{
        schema_name: string;
        func_name: string;
        config: string[] | null;
        pub: boolean;
        anon: boolean;
      }>(`
        select
          n.nspname as schema_name,
          p.proname as func_name,
          p.proconfig as config,
          has_function_privilege('public', p.oid, 'EXECUTE') as pub,
          has_function_privilege('anon', p.oid, 'EXECUTE') as anon
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where p.prosecdef = true
          and n.nspname in ('public', 'private')
      `);

      expect(res.rows.length).toBeGreaterThanOrEqual(130);
      const missingSp = res.rows.filter(
        (r) => !r.config || !r.config.some((c) => c.startsWith("search_path=")),
      );
      const pubExec = res.rows.filter((r) => r.pub);
      const anonExec = res.rows.filter((r) => r.anon);

      expect(missingSp).toEqual([]);
      expect(pubExec).toEqual([]);
      expect(anonExec).toEqual([]);
    });
  });
});
