/**
 * Returns `path` only when it is a same-origin path ("/x?y#z"); otherwise `fallback`.
 * Blocks protocol-relative ("//evil.com"), backslash ("/\\evil.com") and absolute URLs (open redirect).
 */
export function sanitizeNextPath(path: string | null | undefined, fallback = "/") {
  if (typeof path !== "string") return fallback;
  return /^\/(?![/\\])/.test(path) && !/[\u0000-\u001f]/.test(path) ? path : fallback;
}
