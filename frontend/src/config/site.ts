/**
 * Public origin of the site (canonical URLs, metadataBase, sitemap.xml, robots.txt).
 * Set NEXT_PUBLIC_APP_URL in each deployment (frontend/.env.example); a bare host gets https://.
 */
const DEFAULT_SITE_URL = "http://localhost:3000";

export function getSiteUrl(raw: string | undefined = process.env.NEXT_PUBLIC_APP_URL): URL {
  const value = raw?.trim();
  if (!value) return new URL(DEFAULT_SITE_URL);
  const normalized = /^https?:\/\//i.test(value) ? value : `https://${value.replace(/^\/+/, "")}`;
  try {
    return new URL(normalized);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

/** Absolute URL for a site path, without a trailing slash on the origin ("/" stays the bare origin). */
export function absoluteUrl(path: string, base: URL = getSiteUrl()): string {
  const origin = base.origin + base.pathname.replace(/\/+$/, "");
  return path === "/" ? origin : `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}
