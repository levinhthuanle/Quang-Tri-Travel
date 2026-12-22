import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { localizedPath, matchPathname } from "@/i18n/pathname-match";
import { LOCALE_COOKIE, routing } from "@/i18n/routing";
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  newGuestSession,
  requiresAccount,
  sessionMaxAge,
  verifySessionToken,
  type AuthSession
} from "@/modules/identity/shared";

const handleI18nRouting = createMiddleware(routing);

/** Retired URLs -> their replacement (permanent). "/" became the public dashboard in 001 Phase 4 (FR-022). */
const PERMANENT_REDIRECTS: Record<string, string> = {
  "/dashboard": "/",
  "/en/dashboard": "/en"
};

function isSecureRequest(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)) return false;
  return request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:";
}

/**
 * 0. Retired URLs -> permanent redirect (308).
 * 1. Guest mode (spec 008 FR-010): a visitor without a valid session gets a guest session right away. It is written
 *    into the *request* (so this very render already has an identity) and into the response (so the browser keeps it).
 * 2. Saved language: an unprefixed (Vietnamese) URL + NEXT_LOCALE=en -> the English URL (research R1a).
 * 3. Staff pages need a real account (guests are sent to sign in, with ?next=).
 * 4. Everything else -> next-intl.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const retiredTarget = PERMANENT_REDIRECTS[pathname.replace(/\/$/, "") || "/"];
  if (retiredTarget) {
    const url = request.nextUrl.clone();
    url.pathname = retiredTarget;
    return NextResponse.redirect(url, 308);
  }

  let session: AuthSession | null = await verifySessionToken(request.cookies.get(AUTH_COOKIE_NAME)?.value);
  let issuedToken: string | null = null;
  if (!session) {
    session = newGuestSession();
    issuedToken = await createSessionToken(session);
    request.cookies.set(AUTH_COOKIE_NAME, issuedToken);
  }

  const finish = (response: NextResponse) => {
    if (issuedToken && session) {
      response.cookies.set({
        name: AUTH_COOKIE_NAME,
        value: issuedToken,
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(request),
        path: "/",
        maxAge: sessionMaxAge(session)
      });
    }
    return response;
  };

  const match = matchPathname(pathname);

  if (match && !match.hasPrefix && request.cookies.get(LOCALE_COOKIE)?.value === "en") {
    const url = request.nextUrl.clone();
    url.pathname = localizedPath(match.internal, "en", match.params);
    return finish(NextResponse.redirect(url));
  }

  if (match && requiresAccount(match.internal) && session.isGuest) {
    const url = request.nextUrl.clone();
    url.pathname = localizedPath("/login", match.locale);
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return finish(NextResponse.redirect(url));
  }

  return finish(handleI18nRouting(request));
}

export const config = {
  // All pages; skip API routes (proxied to the backend), Next internals and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"]
};
