import type { ReactNode } from "react";

import { PermissionGuard } from "@/components/shared/permission-guard";
import { requireActiveProfile } from "@/services/authorization";

export const dynamic = "force-dynamic";

/**
 * Server-side authorization boundary for the Management Portal (/management/**).
 * Operations-only roles (e.g. factory_operator, storekeeper) cannot access Management routes.
 */
export default async function ManagementPortalLayout({ children }: { children: ReactNode }) {
  const principal = await requireActiveProfile();

  if (!principal.permissions.has("portal.management.view")) {
    return <PermissionGuard permission="portal.management.view" />;
  }

  return <>{children}</>;
}
