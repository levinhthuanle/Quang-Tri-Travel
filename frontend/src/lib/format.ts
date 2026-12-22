/**
 * Locale-aware formatting (spec 001 FR-009). Currency is always VND; only the presentation changes:
 *   vi: 1.200.000 ₫ · 11/12/2026 · 07:30       en: ₫1,200,000 · Dec 11, 2026 · 7:30 AM
 * All times are shown in Vietnam time, whatever the server or browser timezone.
 */
export type FormatLocale = "vi" | "en";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const intlLocale = (locale: FormatLocale) => (locale === "en" ? "en-US" : "vi-VN");

export function formatVnd(value: number, locale: FormatLocale = "vi") {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value);
}

export function formatNumber(value: number, locale: FormatLocale = "vi", maximumFractionDigits = 1) {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits }).format(value);
}

/** Average rating with one decimal, or the "new" label when there are no ratings yet. */
export function formatRating(value: number, locale: FormatLocale = "vi") {
  if (value <= 0) return locale === "en" ? "New" : "Mới";
  return new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

export function formatDate(value: Date | string, locale: FormatLocale = "vi") {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TIME_ZONE,
    ...(locale === "en" ? { month: "short", day: "numeric", year: "numeric" } : { day: "2-digit", month: "2-digit", year: "numeric" })
  }).format(new Date(value));
}

export function formatTime(value: Date | string, locale: FormatLocale = "vi") {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TIME_ZONE,
    hour: locale === "en" ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: locale === "en"
  }).format(new Date(value));
}

/**
 * "20.000 ₫ - 50.000 ₫", or null when the price is unknown (real catalog data without prices, hasPriceInfo = false).
 */
export function formatPriceRange(
  place: { minPrice: number; maxPrice: number; hasPriceInfo?: boolean },
  locale?: FormatLocale
): string | null {
  if (place.hasPriceInfo === false) return null;
  return `${formatVnd(place.minPrice, locale)} - ${formatVnd(place.maxPrice, locale)}`;
}
