import type { ReactNode } from "react";

import { PermissionGuard } from "@/components/shared/permission-guard";
import { requireActiveProfile } from "@/services/authorization";

export const dynamic = "force-dynamic";

/**
 * Server-side authorization boundary for the Operations Portal (/operations/**).
 * Management-only roles (e.g. finance_officer, treasury_officer) cannot access Operations routes.
 */
export default async function OperationsPortalLayout({ children }: { children: ReactNode }) {
  const principal = await requireActiveProfile();

  if (!principal.permissions.has("portal.operations.view")) {
    return <PermissionGuard permission="portal.operations.view" />;
  }

  return <>{children}</>;
}
