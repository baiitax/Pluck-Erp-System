/**
 * Validates that a post-authentication redirect path stays strictly inside the ERP origin.
 * Rejects protocol-relative URLs (`//evil.com`), backslash tricks (`/\evil.com`), and control chars.
 */
export function sanitizeInternalRedirectPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\") || trimmed.includes("\\")) return fallback;
  if (/[\r\n\t\0]/.test(trimmed)) return fallback;
  return trimmed;
}
