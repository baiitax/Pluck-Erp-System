import { redirect } from "next/navigation";

import { signOutAction } from "@/app/(auth)/actions";
import { MfaSetupForm } from "@/components/auth/mfa-setup-form";
import { sanitizeInternalRedirectPath } from "@/lib/auth/redirect";
import { isEnvironmentConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MfaSetupPage({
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
          Privileged Access Security (AD-03)
        </p>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Set up multi-factor authentication
        </h1>
        <p className="text-sm text-muted-foreground">
          Your role requires verified two-factor authentication (AAL2) before accessing Pluck Agro ERP.
        </p>
      </div>

      <MfaSetupForm nextPath={nextPath} />

      <form action={signOutAction} className="text-center">
        <button type="submit" className="text-xs font-medium text-brand-700 hover:underline">
          Sign out instead
        </button>
      </form>
    </div>
  );
}
