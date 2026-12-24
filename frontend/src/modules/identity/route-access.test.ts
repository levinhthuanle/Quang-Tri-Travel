import { describe, expect, it } from "vitest";
import { routing, type AppPathname } from "@/i18n/routing";
import { ACCOUNT_ROUTES, requiresAccount } from "./route-access";

describe("route access (guest mode)", () => {
  it("lets guests use every traveler page", () => {
    const traveler: AppPathname[] = [
      "/",
      "/restaurants",
      "/restaurants/[slug]",
      "/map",
      "/favorites",
      "/profile",
      "/tours",
      "/tours/[id]",
      "/tour-generator",
      "/login",
      "/register"
    ];
    expect(traveler.filter(requiresAccount)).toEqual([]);
  });

  it("requires an account only for staff pages", () => {
    expect(requiresAccount("/admin")).toBe(true);
    expect(requiresAccount("/admin/places/[id]")).toBe(true);
    expect(requiresAccount("/admin/areas")).toBe(true);
  });

  it("only lists routes that exist", () => {
    const known = new Set(Object.keys(routing.pathnames));
    expect(ACCOUNT_ROUTES.filter((route) => !known.has(route))).toEqual([]);
  });
});
