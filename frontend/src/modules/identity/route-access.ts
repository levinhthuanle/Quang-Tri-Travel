import type { AppPathname } from "@/i18n/routing";

/**
 * Guest mode (spec 008 FR-014, constitution 2.0.0): every traveler page works without signing in.
 * Only staff pages require a real (non-guest) account; role checks happen in the page and the backend.
 */
export const ACCOUNT_ROUTES = [
  "/admin",
  "/admin/places",
  "/admin/places/[id]",
  "/admin/restaurants",
  "/admin/restaurants/[id]",
  "/admin/stays",
  "/admin/stays/[id]",
  "/admin/areas",
  "/admin/areas/[id]"
] as const satisfies readonly AppPathname[];

const accountRoutes = new Set<AppPathname>(ACCOUNT_ROUTES);

export function requiresAccount(internal: AppPathname) {
  return accountRoutes.has(internal);
}
