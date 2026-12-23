import type { MetadataRoute } from "next";
import { absoluteUrl, getSiteUrl } from "@/config/site";
import { getPathname } from "@/i18n/navigation";
import { routing, type AppLocale, type AppPathname } from "@/i18n/routing";

/**
 * sitemap.xml / robots.txt building blocks (src/app/sitemap.ts, src/app/robots.ts).
 * URLs come from the localized pathnames in src/i18n/routing.ts, so /quan-an and /en/restaurants stay in sync.
 */
type Href = Parameters<typeof getPathname>[0]["href"];

export type SitemapSource = {
  placeSlugs: () => Promise<string[]>;
  restaurantSlugs: () => Promise<string[]>;
};

const STATIC_PAGES: ReadonlyArray<{ href: Href; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }> = [
  { href: "/", priority: 1, changeFrequency: "daily" },
  { href: "/places", priority: 0.9, changeFrequency: "weekly" },
  { href: "/restaurants", priority: 0.9, changeFrequency: "weekly" },
  { href: "/map", priority: 0.7, changeFrequency: "weekly" },
  { href: "/tour-generator", priority: 0.7, changeFrequency: "weekly" },
  { href: "/photo-credits", priority: 0.2, changeFrequency: "monthly" },
  { href: "/privacy", priority: 0.1, changeFrequency: "monthly" },
  { href: "/terms", priority: 0.1, changeFrequency: "monthly" }
];

/** Pages search engines should not index (account, staff, API); listed for every locale's public path. */
const PRIVATE_PATHNAMES: AppPathname[] = ["/admin", "/profile", "/favorites", "/login", "/register"];

export function localizedUrl(href: Href, locale: AppLocale, base?: URL): string {
  return absoluteUrl(getPathname({ href, locale }), base);
}

function entriesFor(href: Href, extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates">, base?: URL) {
  const languages = Object.fromEntries(
    routing.locales.map((locale) => [locale, localizedUrl(href, locale, base)] as const)
  ) as Record<string, string>;
  languages["x-default"] = languages[routing.defaultLocale];
  return routing.locales.map((locale) => ({ url: languages[locale], alternates: { languages }, ...extra }));
}

/** A failing backend must not break the build or the route: dynamic entries are dropped, static ones stay. */
async function safely(load: () => Promise<string[]>): Promise<string[]> {
  try {
    return [...new Set(await load())].filter(Boolean);
  } catch (error) {
    console.warn("[sitemap] could not load dynamic entries:", error instanceof Error ? error.message : error);
    return [];
  }
}

export async function buildSitemap(source: SitemapSource, base: URL = getSiteUrl()): Promise<MetadataRoute.Sitemap> {
  const [placeSlugs, restaurantSlugs] = await Promise.all([safely(source.placeSlugs), safely(source.restaurantSlugs)]);
  return [
    ...STATIC_PAGES.flatMap(({ href, priority, changeFrequency }) =>
      entriesFor(href, { priority, changeFrequency }, base)
    ),
    ...placeSlugs.flatMap((slug) =>
      entriesFor({ pathname: "/places/[slug]", params: { slug } }, { priority: 0.8, changeFrequency: "weekly" }, base)
    ),
    ...restaurantSlugs.flatMap((slug) =>
      entriesFor(
        { pathname: "/restaurants/[slug]", params: { slug } },
        { priority: 0.6, changeFrequency: "weekly" },
        base
      )
    )
  ];
}

export function buildRobots(base: URL = getSiteUrl()): MetadataRoute.Robots {
  const privatePaths = PRIVATE_PATHNAMES.flatMap((pathname) =>
    routing.locales.map((locale) => getPathname({ href: pathname as Href, locale }))
  );
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", ...new Set(privatePaths)] }],
    sitemap: absoluteUrl("/sitemap.xml", base)
  };
}
