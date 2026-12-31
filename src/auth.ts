/**
 * Token in an Authorization header, without the `Bearer` scheme, or undefined when there is none.
 * Scheme names are case-insensitive. A header with another scheme is returned as it is.
 */
export function getTokenFromHeader(
  authHeader: string | null | undefined,
): string | undefined {
  return authHeader?.replace(/^Bearer(\s+|$)/i, "").trim() || undefined;
}
