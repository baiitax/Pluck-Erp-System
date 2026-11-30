/**
 * Server/runtime JWT payload parser for verified Supabase access tokens.
 *
 * SECURITY: Never trust a decoded JWT payload on its own for authentication.
 * Always verify the user session via `supabase.auth.getUser()` first; this helper
 * only extracts `iat` and `aal` claims from the already-verified session JWT so
 * `DEF-003` (per-token revocation against `sessions_valid_after`) and `AD-03`
 * (mandatory AAL2 for privileged roles) can be enforced accurately.
 */

export type AssuranceLevel = "aal1" | "aal2";

export type ParsedJwtClaims = {
  sub: string | null;
  iatSeconds: number | null;
  iatMs: number | null;
  aal: AssuranceLevel;
};

function decodeBase64Url(segment: string): string {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padding);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(padded, "base64").toString("utf8");
  }
  return atob(padded);
}

/** Extracts `sub`, `iat`, and `aal` from a JWT access token. Fails closed (null `iat`, `aal1`) on malformed input. */
export function parseJwtClaims(accessToken: string | null | undefined): ParsedJwtClaims {
  if (!accessToken) {
    return { sub: null, iatSeconds: null, iatMs: null, aal: "aal1" };
  }
  const parts = accessToken.split(".");
  if (parts.length !== 3 || !parts[1]) {
    return { sub: null, iatSeconds: null, iatMs: null, aal: "aal1" };
  }
  try {
    const raw = JSON.parse(decodeBase64Url(parts[1])) as Record<string, unknown>;
    const sub = typeof raw.sub === "string" && raw.sub.length > 0 ? raw.sub : null;
    const iatSeconds =
      typeof raw.iat === "number" && Number.isFinite(raw.iat) && raw.iat > 0
        ? Math.floor(raw.iat)
        : null;
    const aal: AssuranceLevel = raw.aal === "aal2" ? "aal2" : "aal1";
    return {
      sub,
      iatSeconds,
      iatMs: iatSeconds !== null ? iatSeconds * 1000 : null,
      aal,
    };
  } catch {
    return { sub: null, iatSeconds: null, iatMs: null, aal: "aal1" };
  }
}

/**
 * DEF-003: Determines whether a token issued at `tokenIssuedAtMs` has been revoked by
 * `sessionsValidAfterIso`. Fails closed if `tokenIssuedAtMs` is missing when a non-epoch
 * revocation boundary is set.
 */
export function isSessionTokenRevoked(
  tokenIssuedAtMs: number | null,
  sessionsValidAfterIso: string | null | undefined,
): boolean {
  if (!sessionsValidAfterIso) return false;
  const validAfterMs = Date.parse(sessionsValidAfterIso);
  if (Number.isNaN(validAfterMs) || validAfterMs <= 0) return false;
  if (tokenIssuedAtMs === null) return true;
  return tokenIssuedAtMs < validAfterMs;
}
