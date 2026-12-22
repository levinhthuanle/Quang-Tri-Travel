import type { NextResponse } from "next/server";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type AppLocale } from "./routing";

/** Persist the visitor's language choice (read by src/proxy.ts). Not HTTP-only: the switcher also writes it. */
export function setLocaleCookie(response: NextResponse, locale: AppLocale) {
  response.cookies.set({ name: LOCALE_COOKIE, value: locale, path: "/", sameSite: "lax", maxAge: LOCALE_COOKIE_MAX_AGE });
}
