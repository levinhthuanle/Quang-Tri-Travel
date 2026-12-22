import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { backend } from "@/lib/api/backend";
import { ApiRequestError } from "@/lib/api/server";
import type { SafeUser } from "@/lib/api/types";
import { hasAnyRole, type AuthRole } from "./roles";

/**
 * The visitor, as seen by the backend (spec 008 guest mode). Every visitor has a session (src/proxy.ts mints a guest
 * one), so this is normally never null; a guest that has not saved anything is a "virtual" user (isGuest: true).
 */
export const getCurrentUser = cache(async (): Promise<SafeUser | null> => {
  try {
    return await backend.me();
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    throw error;
  }
});

/** Traveler pages: guests are welcome. Only a missing/invalid session (should not happen) sends to sign-in. */
export async function requireUser(): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user) return redirect({ href: "/login", locale: await getLocale() });
  return user;
}

/** Staff pages: a real account with one of `roles`. Guests go to sign-in, other users to the home page. */
export async function requireRole(roles: AuthRole[]): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user || user.isGuest) return redirect({ href: "/login", locale: await getLocale() });
  if (!hasAnyRole(user.role, roles)) return redirect({ href: "/", locale: await getLocale() });
  return user;
}
