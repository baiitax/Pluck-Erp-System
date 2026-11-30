import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AuthenticatedUser } from "@/types/auth.types";

export type PendingApprovalsSummary = {
  total: number | null;
  requisitions: number | null;
  delegations: number | null;
  inspections: number | null;
  hasError: boolean;
  errorMessage: string | null;
};

/**
 * Wave 1D Honest Pending Approvals Loader (DEF-015):
 * Queries real pending items across procurement requisitions, governance delegations,
 * and quality inspections under the caller's RLS permissions.
 *
 * CRITICAL HONESTY RULE: If a database query fails, `hasError` is `true` and `total` is `null`
 * so the dashboard NEVER silently renders a false `0`.
 */
export async function getPendingApprovalsSummary(
  principal: AuthenticatedUser,
): Promise<PendingApprovalsSummary> {
  const supabase = await createSupabaseServerClient();

  let requisitions: number | null = 0;
  let delegations: number | null = 0;
  let inspections: number | null = 0;
  const errors: string[] = [];

  const tasks: Promise<void>[] = [];

  if (principal.permissions.has("procurement.requisition.view")) {
    tasks.push(
      Promise.resolve(
        supabase
          .from("purchase_requisitions")
          .select("id", { head: true, count: "exact" })
          .in("status", ["submitted", "under_review"]),
      ).then(({ count, error }) => {
        if (error) {
          requisitions = null;
          errors.push("requisitions");
        } else {
          requisitions = count ?? 0;
        }
      }),
    );
  }

  if (principal.permissions.has("governance.delegations.view")) {
    tasks.push(
      Promise.resolve(
        supabase
          .from("approval_delegations")
          .select("id", { head: true, count: "exact" })
          .eq("status", "pending_approval"),
      ).then(({ count, error }) => {
        if (error) {
          delegations = null;
          errors.push("delegations");
        } else {
          delegations = count ?? 0;
        }
      }),
    );
  }

  if (principal.permissions.has("quality.inspection.view")) {
    tasks.push(
      Promise.resolve(
        supabase
          .from("quality_inspections")
          .select("id", { head: true, count: "exact" })
          .eq("status", "submitted"),
      ).then(({ count, error }) => {
        if (error) {
          inspections = null;
          errors.push("inspections");
        } else {
          inspections = count ?? 0;
        }
      }),
    );
  }

  await Promise.all(tasks);

  if (errors.length > 0) {
    return {
      total: null,
      requisitions,
      delegations,
      inspections,
      hasError: true,
      errorMessage: `Live approval counts could not be retrieved (${errors.join(", ")}).`,
    };
  }

  return {
    total: (requisitions ?? 0) + (delegations ?? 0) + (inspections ?? 0),
    requisitions,
    delegations,
    inspections,
    hasError: false,
    errorMessage: null,
  };
}
