"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sanitizeInternalRedirectPath } from "@/lib/auth/redirect";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type EnrollmentState = {
  factorId: string;
  qrCode: string;
  secret: string;
};

export function MfaSetupForm({ nextPath = "/dashboard" }: { nextPath?: string }) {
  const router = useRouter();
  const [enrollment, setEnrollment] = useState<EnrollmentState | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function beginEnrollment() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const verifiedTotp = factors?.totp?.find((f: { status: string }) => f.status === "verified");
        if (verifiedTotp) {
          router.replace(`/auth/mfa-verify?next=${encodeURIComponent(nextPath)}`);
          return;
        }

        // Clean up any stale unverified TOTP factors before creating a fresh enrollment.
        for (const unverified of factors?.all?.filter((f: { status: string; id: string }) => f.status === "unverified") ?? []) {
          await supabase.auth.mfa.unenroll({ factorId: unverified.id });
        }

        const { data, error: enrollError } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: "Pluck ERP Authenticator",
        });

        if (!active) return;
        if (enrollError || !data) {
          setError(enrollError?.message ?? "Could not initialize MFA enrollment.");
          setLoading(false);
          return;
        }

        setEnrollment({
          factorId: data.id,
          qrCode: data.totp.qr_code,
          secret: data.totp.secret,
        });
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unexpected MFA enrollment error.");
        setLoading(false);
      }
    }

    void beginEnrollment();
    return () => {
      active = false;
    };
  }, [nextPath, router]);

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    if (!enrollment) return;
    setError(null);
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollment.factorId,
        code: code.trim(),
      });

      if (verifyError) {
        setError(verifyError.message || "Invalid 6-digit verification code.");
        setSubmitting(false);
        return;
      }

      await fetch("/api/auth/mfa-audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event: "mfa_enrolled" }),
      }).catch(() => {});

      router.replace(sanitizeInternalRedirectPath(nextPath, "/dashboard"));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify MFA code.");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Preparing multi-factor authentication setup...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <Alert tone="danger" title="MFA enrollment issue">
          {error}
        </Alert>
      )}

      {enrollment && (
        <div className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">1. Scan with your authenticator app</p>
            <p className="text-xs text-muted-foreground">
              Use Google Authenticator, Microsoft Authenticator, 1Password, or Authy to scan this QR code.
            </p>
          </div>

          <div className="flex justify-center rounded-md border border-border bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrollment.qrCode}
              alt="TOTP authenticator setup QR code"
              className="size-44"
            />
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Manual setup key</p>
            <code className="block break-all rounded bg-muted px-3 py-2 font-mono text-xs text-foreground">
              {enrollment.secret}
            </code>
          </div>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="mfa-code" className="text-sm font-medium text-foreground">
            2. Enter the 6-digit code from your authenticator app
          </label>
          <Input
            id="mfa-code"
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

        <Button type="submit" className="w-full" disabled={submitting || code.length !== 6 || !enrollment}>
          {submitting ? "Verifying..." : "Enable MFA and continue"}
        </Button>
      </form>
    </div>
  );
}
