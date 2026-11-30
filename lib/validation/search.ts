/**
 * Sanitizes user search text before interpolation into PostgREST `.or(...)` / `.ilike(...)` filters.
 * Strips SQL wildcard chars (`%`, `_`), PostgREST logic/grouping delimiters (`,`, `(`, `)`, `.`, `*`),
 * quotes, backslashes, and control characters (W1E-010).
 */
export function sanitizePostgrestSearchTerm(raw: string): string {
  return raw
    .replace(/[%_,().*\\"'\r\n\t\0]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildSafeIlikePattern(raw: string): string | null {
  const cleaned = sanitizePostgrestSearchTerm(raw);
  if (cleaned.length < 2) return null;
  return `%${cleaned}%`;
}
