import { describe, expect, it } from "vitest";
import { AUTH_ROLES, hasAnyRole, hasRole, isAuthRole } from "./roles";

describe("roles", () => {
  it("lets a PARTNER do everything a USER can", () => {
    expect(hasRole("PARTNER", "USER")).toBe(true);
    expect(hasAnyRole("PARTNER", ["USER"])).toBe(true);
  });

  it("does not let a USER act as PARTNER", () => {
    expect(hasRole("USER", "PARTNER")).toBe(false);
  });

  it("keeps PARTNER out of moderation and admin", () => {
    expect(hasAnyRole("PARTNER", ["ADMIN", "MODERATOR"])).toBe(false);
    expect(hasAnyRole("PARTNER", ["ADMIN"])).toBe(false);
  });

  it("matches staff roles exactly", () => {
    expect(hasAnyRole("MODERATOR", ["ADMIN", "MODERATOR"])).toBe(true);
    expect(hasAnyRole("MODERATOR", ["ADMIN"])).toBe(false);
    expect(hasAnyRole("ADMIN", ["ADMIN"])).toBe(true);
  });

  it("validates role strings", () => {
    for (const role of AUTH_ROLES) expect(isAuthRole(role)).toBe(true);
    expect(isAuthRole("ROOT")).toBe(false);
    expect(isAuthRole(undefined)).toBe(false);
  });
});
