import type { Metadata } from "next";
import Link from "next/link";
import { LuArrowRight, LuFactory, LuShieldCheck } from "react-icons/lu";

import { PageHeader } from "@/components/shared/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PORTAL_DEFINITIONS } from "@/config/portals.config";
import { requirePermission } from "@/services/authorization";
import { getPendingApprovalsSummary } from "@/services/dashboard/summary";

export const metadata: Metadata = { title: "Operations Portal" };
export const dynamic = "force-dynamic";

export default async function OperationsPortalPage() {
  const principal = await requirePermission("portal.operations.view");
  const portal = PORTAL_DEFINITIONS.operations;
  const approvals = await getPendingApprovalsSummary(principal);
  const visibleModules = portal.modules.filter((m) => principal.permissions.has(m.permission));

  return (
    <div className="space-y-5">
      <PageHeader
        title={portal.name}
        description={portal.tagline}
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Operations Portal" }]}
        badge={
          <Badge tone="brand" dot>
            {portal.legacyMappedPageCount} mapped legacy routes
          </Badge>
        }
      />

      {approvals.hasError && (
        <Alert tone="danger" title="Live operational queue metrics unavailable">
          {approvals.errorMessage}
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-ink-muted">Portal Scope</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-lg font-semibold text-ink">
            <LuFactory className="size-5 text-brand-600" aria-hidden />
            Warehouse, Plant &amp; QA
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-ink-muted">Pending Operational Reviews</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-semibold text-ink">
            {approvals.total === null ? (
              <span className="text-danger-600">Unavailable (DB error)</span>
            ) : (
              <span>{approvals.total}</span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-ink-muted">Security Enforcement</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-lg font-semibold text-ink">
            <LuShieldCheck className="size-5 text-brand-600" aria-hidden />
            7-Scope PostgreSQL RLS
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {visibleModules.map((mod) => (
          <Card key={mod.id}>
            <CardHeader>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CardTitle>{mod.label}</CardTitle>
                  <Badge tone={mod.status === "LIVE" ? "success" : "warning"}>
                    {mod.status === "LIVE" ? "Live" : "Scheduled (Wave 2+)"}
                  </Badge>
                </div>
                <CardDescription>{mod.description}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-2 text-xs text-ink-subtle">
              <span>{mod.waveNote}</span>
              <Link
                href={mod.href}
                className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-700 hover:underline"
              >
                Open
                <LuArrowRight className="size-3.5" aria-hidden />
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
