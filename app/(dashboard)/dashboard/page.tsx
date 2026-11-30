import type { Metadata } from "next";
import Link from "next/link";
import { LuBuilding2 as Building2, LuCircleCheck as CheckCircle2, LuClipboardList as ClipboardList, LuClock3 as Clock3, LuDatabase as Database, LuShieldCheck as ShieldCheck, LuTriangleAlert as TriangleAlert, LuUsers as Users } from "react-icons/lu";

import { MetricCard } from "@/components/shared/metric-card";
import { PageHeader } from "@/components/shared/page-header";
import { ModuleStatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { formatRelative } from "@/lib/formatting";
import { NAVIGATION } from "@/config/navigation.config";
import { requireActiveProfile } from "@/services/authorization";
import { getAuditEvents } from "@/services/audit/get-audit-events";
import { getPendingApprovalsSummary } from "@/services/dashboard/summary";
import { employeeFullName } from "@/services/employees/get-employees";
import { getSystemHealth } from "@/services/system/health-check";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const principal = await requireActiveProfile();
  const [health, approvals] = await Promise.all([
    getSystemHealth(),
    getPendingApprovalsSummary(principal),
  ]);
  const canViewAudit = principal.permissions.has("governance.audit.view");

  let recentActivity: Awaited<ReturnType<typeof getAuditEvents>> | null = null;
  let auditQueryError = false;
  if (canViewAudit) {
    try {
      recentActivity = await getAuditEvents({ pageSize: 10 });
    } catch {
      auditQueryError = true;
    }
  }

  const canManagement = principal.permissions.has("portal.management.view");
  const canOperations = principal.permissions.has("portal.operations.view");
  const displayName =
    principal.profile.display_name ??
    (principal.employee ? employeeFullName(principal.employee) : principal.user.email);

  return (
    <div>
      <PageHeader
        title={`Welcome, ${displayName}`}
        description="Delivered so far: identity and governance, master data, procurement, inventory and production, quality management, and Wave 1 dual-portal security foundations."
        breadcrumbs={[{ label: "Dashboard" }]}
        badge={
          <Badge tone="brand" dot>
            {principal.roles[0]?.roleName ?? "No role"}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canManagement && (
              <Link href="/management" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Management Portal
              </Link>
            )}
            {canOperations && (
              <Link href="/operations" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Operations Portal
              </Link>
            )}
            {principal.permissions.has("access.accounts.view") && (
              <Link href="/administration/users" className={buttonVariants({ variant: "primary", size: "sm" })}>
                Manage access
              </Link>
            )}
          </div>
        }
      />

      {(health.checks.database !== "ok" || approvals.hasError || auditQueryError) && (
        <div className="mb-4">
          <Alert tone="danger" title="Database connectivity or query error">
            {health.checks.database !== "ok"
              ? `Database health check reported "${health.checks.database}". Metrics below reflect live query failures rather than zero placeholders.`
              : approvals.errorMessage ??
                "Recent activity could not be retrieved from the database. Retry shortly."}
          </Alert>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Account status"
          value={principal.profile.is_active ? "Active" : "Inactive"}
          hint={principal.requiresMfa ? "Privileged MFA (AAL2) verified" : "Enforced on every request"}
          icon={CheckCircle2}
          tone="brand"
        />
        <MetricCard
          label="Pending approvals"
          value={approvals.total === null ? "Unavailable" : String(approvals.total)}
          hint={
            approvals.hasError
              ? "Live database query failed"
              : "Live requisitions, delegations & QA reviews"
          }
          icon={ClipboardList}
          tone={approvals.hasError ? "danger" : "brand"}
        />
        <MetricCard
          label="Database"
          value={health.checks.database === "ok" ? "Connected" : health.checks.database}
          hint="Row Level Security enabled"
          icon={Database}
          tone={health.checks.database === "ok" ? "brand" : "danger"}
        />
        <MetricCard
          label="Effective permissions"
          value={String(principal.permissions.size)}
          hint={`Across ${principal.roles.length} role${principal.roles.length === 1 ? "" : "s"}`}
          icon={ShieldCheck}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Your access</CardTitle>
              <CardDescription>
                Permissions are resolved from your role assignments on every request and enforced again in the
                database.
              </CardDescription>
            </div>
            <Link href="/profile" className="text-xs font-medium text-brand-700 hover:underline">
              View profile
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-subtle">Roles</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {principal.roles.length === 0 ? (
                  <span className="text-xs text-ink-muted">No active roles assigned.</span>
                ) : (
                  principal.roles.map((role) => (
                    <Badge key={role.id} tone="info" dot>
                      {role.roleName}
                    </Badge>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-subtle">
                Departments &amp; profile
              </p>
              <dl className="mt-1.5 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                <div className="flex justify-between gap-2 border-b border-border pb-1">
                  <dt className="text-ink-muted">Display name</dt>
                  <dd className="font-medium text-ink">{displayName}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border pb-1">
                  <dt className="text-ink-muted">Employee number</dt>
                  <dd className="font-medium text-ink">{principal.employee?.employee_number ?? "Not linked"}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border pb-1">
                  <dt className="text-ink-muted">Job title</dt>
                  <dd className="font-medium text-ink">{principal.employee?.job_title ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border pb-1">
                  <dt className="text-ink-muted">Last sign-in</dt>
                  <dd className="font-medium text-ink">{formatRelative(principal.profile.last_login_at)}</dd>
                </div>
              </dl>
            </div>

            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-subtle">
                Module availability
              </p>
              <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                {NAVIGATION.flatMap((group) => group.items)
                  .filter((item) => principal.permissions.has(item.permission))
                  .map((item) => (
                    <li key={item.href} className="flex items-center justify-between gap-2 text-xs">
                      <Link href={item.href} className="truncate text-ink-muted hover:text-ink hover:underline">
                        {item.label}
                      </Link>
                      <ModuleStatusBadge status={item.status} />
                    </li>
                  ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Authorised audit history only</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {!canViewAudit ? (
                <p className="text-xs text-ink-muted">
                  Your role does not include <code className="rounded bg-surface-sunken px-1">audit.view</code>.
                </p>
              ) : recentActivity && recentActivity.rows.length > 0 ? (
                <ul className="space-y-2.5">
                  {recentActivity.rows.slice(0, 6).map((event) => (
                    <li key={event.id} className="flex gap-2 text-xs">
                      <Clock3 className="mt-0.5 size-3.5 shrink-0 text-ink-subtle" aria-hidden />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{event.description ?? event.action}</p>
                        <p className="text-[0.6875rem] text-ink-subtle">
                          {event.module} · {formatRelative(event.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={ClipboardList}
                  title="No activity recorded yet"
                  description="Administrative changes will appear here as they happen."
                />
              )}
              {canViewAudit ? (
                <Link
                  href="/audit-logs"
                  className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-3 w-full")}
                >
                  Open audit log
                </Link>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>System status</CardTitle>
                <CardDescription>Live checks, not sample data</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-ink-muted">
                  <Database className="size-3.5" aria-hidden /> Database
                </span>
                <ModuleStatusBadge status={health.checks.database === "ok" ? "ready" : "planned"} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-ink-muted">
                  <ShieldCheck className="size-3.5" aria-hidden /> Environment
                </span>
                <ModuleStatusBadge status={health.checks.environment === "ok" ? "ready" : "planned"} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-ink-muted">
                  <Users className="size-3.5" aria-hidden /> Users &amp; access
                </span>
                <Badge tone="success" dot>
                  Available
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-ink-muted">
                  <Building2 className="size-3.5" aria-hidden /> Departments
                </span>
                <Badge tone="success" dot>
                  Available
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-ink-muted">
                  <TriangleAlert className="size-3.5" aria-hidden /> Pending approvals
                </span>
                <Badge tone="pending" dot>
                  Not built yet
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
