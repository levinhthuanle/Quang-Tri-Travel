/**
 * Review flags of imported records (backend: Place/Stay/Restaurant `flags`, e.g. "needs_review", "source:wikipedia",
 * "coords_unverified"). Pure helpers shared by the admin lists (server) and editors (client).
 */

export const NEEDS_REVIEW = "needs_review";

/**
 * Import sources offered by the list "source" filter, per admin list (add one when an importer tags rows with a new
 * `source:<name>`; any `?source=<name>` in the URL works and is added to the menu).
 */
export const SOURCE_FILTERS = {
  places: ["wikipedia"],
  restaurants: [],
  stays: []
} as const satisfies Record<"places" | "restaurants" | "stays", readonly string[]>;

const SOURCE_NAMES: Record<string, string> = { wikipedia: "Wikipedia", overture: "Overture Maps" };

export const sourceName = (source: string) => SOURCE_NAMES[source] ?? source;

export type FlagBadge = {
  flag: string;
  tone: "warning" | "info" | "neutral";
  /** Message key under admin.content.flags, or null to show the raw flag. */
  message: "needsReview" | "source" | "coordsUnverified" | "noViArticle" | null;
  values?: { name: string };
};

const ORDER = ["needsReview", "coordsUnverified", "source", "noViArticle"];

/** Badges for the flags an admin acts on; `all` also returns the other flags (licence, heritage, ...) as raw text. */
export function flagBadges(flags: readonly string[] | undefined, all = false): FlagBadge[] {
  const badges: FlagBadge[] = [];
  for (const flag of flags ?? []) {
    if (flag === NEEDS_REVIEW) badges.push({ flag, tone: "warning", message: "needsReview" });
    else if (flag === "coords_unverified") badges.push({ flag, tone: "warning", message: "coordsUnverified" });
    else if (flag === "no_vi_article") badges.push({ flag, tone: "neutral", message: "noViArticle" });
    else if (flag.startsWith("source:"))
      badges.push({ flag, tone: "info", message: "source", values: { name: sourceName(flag.slice(7)) } });
    else if (all) badges.push({ flag, tone: "neutral", message: null });
  }
  const rank = (badge: FlagBadge) => (badge.message ? ORDER.indexOf(badge.message) : ORDER.length);
  return badges.sort((a, b) => rank(a) - rank(b));
}

/** A source entry as a safe external link (http/https only); dataset ids such as "overture:..." stay plain text. */
export function sourceHref(source: string): string | null {
  try {
    const url = new URL(source);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export const toneClass: Record<FlagBadge["tone"], string> = {
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
  neutral: "bg-surface-muted text-content-muted"
};
