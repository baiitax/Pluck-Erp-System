import { NextResponse } from "next/server";

import { isEnvironmentConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recordAuditEvent } from "@/services/audit/record-audit-event";

/**
 * Records verified MFA enrollment / challenge events (AD-03 / W1E-008).
 * Strictly requires a genuine Supabase Auth `aal2` assurance level so an AAL1
 * caller cannot forge MFA compliance audit records.
 */
export async function POST(request: Request) {
  if (!isEnvironmentConfigured()) {
    return NextResponse.json({ ok: false, error: "Not configured" }, { status: 503 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthenticated" }, { status: 401 });
  }

  // W1E-008: Verify real AAL2 assurance level before recording an AAL2 compliance audit event.
  const { data: aalData, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError || aalData?.currentLevel !== "aal2") {
    return NextResponse.json(
      { ok: false, error: "Verified AAL2 assurance level is required to record MFA completion." },
      { status: 403 },
    );
  }

  let body: { event?: string } = {};
  try {
    body = (await request.json()) as { event?: string };
  } catch {
    body = {};
  }

  const action = body.event === "mfa_enrolled" ? "account.mfa_enrolled" : "account.mfa_verified";
  await recordAuditEvent({
    actorUserId: user.id,
    action,
    eventCategory: "authentication",
    severity: "info",
    module: "access",
    entityType: "profile",
    entityId: user.id,
    description:
      action === "account.mfa_enrolled"
        ? "Completed TOTP MFA enrollment (verified AAL2)."
        : "Completed TOTP MFA verification challenge (verified AAL2).",
  });

  return NextResponse.json({ ok: true });
}
