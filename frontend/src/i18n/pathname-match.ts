import { routing, type AppLocale, type AppPathname } from "./routing";

/**
 * Pure helpers to map public URLs <-> internal pathnames without next-intl runtime APIs,
 * so the proxy can reason about routes (auth guard, saved-locale redirect) before next-intl runs.
 */
export type MatchedPath = {
  locale: AppLocale;
  /** true when the URL carried an explicit /en prefix. */
  hasPrefix: boolean;
  internal: AppPathname;
  params: Record<string, string>;
};

const DEFAULT_LOCALE = routing.defaultLocale;

function templateFor(internal: AppPathname, locale: AppLocale): string {
  const config = routing.pathnames[internal] as string | Record<AppLocale, string>;
  return typeof config === "string" ? config : config[locale];
}

function templateToRegex(template: string) {
  const names: string[] = [];
  const source = template
    .split("/")
    .map((segment) => {
      const param = /^\[([^\]]+)\]$/.exec(segment);
      if (!param) return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      names.push(param[1]);
      return "([^/]+)";
    })
    .join("/");
  return { regex: new RegExp(`^${source}/?$`), names };
}

/** Split an incoming pathname into locale + unprefixed path. */
export function splitLocale(pathname: string): { locale: AppLocale; hasPrefix: boolean; rest: string } {
  for (const locale of routing.locales) {
    if (locale === DEFAULT_LOCALE) continue;
    if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
      return { locale, hasPrefix: true, rest: pathname.slice(locale.length + 1) || "/" };
    }
  }
  return { locale: DEFAULT_LOCALE, hasPrefix: false, rest: pathname || "/" };
}

/**
 * Resolve a public pathname to its internal route. Matches the locale's own template first, then any other
 * template (legacy English URLs like /restaurants still resolve; next-intl redirects them to the localized URL).
 */
export function matchPathname(pathname: string): MatchedPath | null {
  const { locale, hasPrefix, rest } = splitLocale(pathname);
  const internals = Object.keys(routing.pathnames) as AppPathname[];
  const candidates: AppLocale[] = [locale, ...routing.locales.filter((item) => item !== locale)];

  for (const templateLocale of candidates) {
    for (const internal of internals) {
      const { regex, names } = templateToRegex(templateFor(internal, templateLocale));
      const match = regex.exec(rest);
      if (!match) continue;
      const params = Object.fromEntries(names.map((name, index) => [name, decodeURIComponent(match[index + 1])]));
      return { locale, hasPrefix, internal, params };
    }
  }
  return null;
}

/** Build the public URL of an internal route for a locale. */
export function localizedPath(internal: AppPathname, locale: AppLocale, params: Record<string, string> = {}) {
  const path = templateFor(internal, locale).replace(/\[([^\]]+)\]/g, (_, name: string) =>
    encodeURIComponent(params[name] ?? "")
  );
  if (locale === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}
