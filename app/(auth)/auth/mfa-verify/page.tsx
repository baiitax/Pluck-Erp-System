import { redirect } from "next/navigation";

import { signOutAction } from "@/app/(auth)/actions";
import { MfaVerifyForm } from "@/components/auth/mfa-verify-form";
import { sanitizeInternalRedirectPath } from "@/lib/auth/redirect";
import { isEnvironmentConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MfaVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeInternalRedirectPath(params.next, "/dashboard");

  if (isEnvironmentConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      redirect("/login");
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">
          Privileged Access Verification (AD-03)
        </p>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Verify your identity
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code from your authenticator app to elevate this session to AAL2.
        </p>
      </div>

      <MfaVerifyForm nextPath={nextPath} />

      <form action={signOutAction} className="text-center">
        <button type="submit" className="text-xs font-medium text-brand-700 hover:underline">
          Sign out of this session
        </button>
      </form>
    </div>
  );
}
