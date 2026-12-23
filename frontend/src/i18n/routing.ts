import { defineRouting } from "next-intl/routing";

/**
 * i18n routing (specs/001-platform-foundation/research.md R1, plan.md "Bảng route").
 * - Vietnamese is the default and has no URL prefix; English lives under /en.
 * - Accept-Language is never used (localeDetection: false). The saved preference cookie is applied
 *   by our own rule in src/proxy.ts (R1a), so next-intl's cookie is disabled.
 * - Keys are internal pathnames (= folder names under src/app/[locale]); values are public URLs.
 */
export const routing = defineRouting({
  locales: ["vi", "en"],
  defaultLocale: "vi",
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
  pathnames: {
    "/": "/",
    "/restaurants": { vi: "/quan-an", en: "/restaurants" },
    "/restaurants/[slug]": { vi: "/quan-an/[slug]", en: "/restaurants/[slug]" },
    "/places": { vi: "/dia-diem", en: "/places" },
    "/privacy": { vi: "/quyen-rieng-tu", en: "/privacy" },
    "/terms": { vi: "/dieu-khoan-su-dung", en: "/terms" },
    "/photo-credits": { vi: "/ghi-cong-anh", en: "/photo-credits" },
    "/places/[slug]": { vi: "/dia-diem/[slug]", en: "/places/[slug]" },
    "/map": { vi: "/ban-do", en: "/map" },
    "/login": { vi: "/dang-nhap", en: "/login" },
    "/register": { vi: "/dang-ky", en: "/register" },
    "/tours": { vi: "/chuyen-di", en: "/trips" },
    "/tours/[id]": { vi: "/chuyen-di/[id]", en: "/trips/[id]" },
    "/tour-generator": { vi: "/tao-tour", en: "/tour-generator" },
    "/favorites": { vi: "/yeu-thich", en: "/favorites" },
    "/profile": { vi: "/ho-so", en: "/profile" },
    "/admin": "/admin",
    "/admin/places": { vi: "/admin/dia-diem", en: "/admin/places" },
    "/admin/places/[id]": { vi: "/admin/dia-diem/[id]", en: "/admin/places/[id]" },
    "/admin/restaurants": { vi: "/admin/quan-an", en: "/admin/restaurants" },
    "/admin/restaurants/[id]": { vi: "/admin/quan-an/[id]", en: "/admin/restaurants/[id]" },
    "/admin/stays": { vi: "/admin/cho-nghi", en: "/admin/stays" },
    "/admin/stays/[id]": { vi: "/admin/cho-nghi/[id]", en: "/admin/stays/[id]" },
    "/admin/areas": { vi: "/admin/khu-vuc", en: "/admin/areas" },
    "/admin/areas/[id]": { vi: "/admin/khu-vuc/[id]", en: "/admin/areas/[id]" }
  }
});

export type AppLocale = (typeof routing.locales)[number];
export type AppPathname = keyof typeof routing.pathnames;
/** Routes without dynamic segments: usable directly as a Link `href` string. */
export type StaticPathname = Exclude<AppPathname, `${string}[${string}`>;

/** Cookie holding the visitor's explicit language choice (set by the language switcher and on sign-in). */
export const LOCALE_COOKIE = "NEXT_LOCALE";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (routing.locales as readonly string[]).includes(value);
}
