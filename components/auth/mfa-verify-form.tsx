"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sanitizeInternalRedirectPath } from "@/lib/auth/redirect";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function MfaVerifyForm({ nextPath = "/dashboard" }: { nextPath?: string }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadFactor() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
        if (!active) return;
        if (listError) {
          setError(listError.message);
          setLoading(false);
          return;
        }
        const verified = factors?.totp?.find((f: { status: string; id: string }) => f.status === "verified");
        if (!verified) {
          router.replace(`/auth/mfa-setup?next=${encodeURIComponent(nextPath)}`);
          return;
        }
        setFactorId(verified.id);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load MFA factors.");
        setLoading(false);
      }
    }

    void loadFactor();
    return () => {
      active = false;
    };
  }, [nextPath, router]);

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    if (!factorId) return;
    setError(null);
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: code.trim(),
      });

      if (verifyError) {
        setError(verifyError.message || "Invalid or expired 6-digit verification code.");
        setSubmitting(false);
        return;
      }

      await fetch("/api/auth/mfa-audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event: "mfa_verified" }),
      }).catch(() => {});

      router.replace(sanitizeInternalRedirectPath(nextPath, "/dashboard"));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify MFA challenge.");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Checking your authenticator factor...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <Alert tone="danger" title="Verification failed">
          {error}
        </Alert>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="mfa-verify-code" className="text-sm font-medium text-foreground">
            Authenticator verification code
          </label>
          <Input
            id="mfa-verify-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="font-mono text-base tracking-[0.25em]"
          />
        </div>

        <Button type="submit" className="w-full" disabled={submitting || code.length !== 6 || !factorId}>
          {submitting ? "Verifying..." : "Verify identity"}
        </Button>
      </form>

      <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">Lost your authenticator device?</strong>{" "}
        Contact a second Super Administrator or System Administrator to run an audited MFA factor
        reset. Self-reset is disabled under policy AD-03.
      </div>
    </div>
  );
}
