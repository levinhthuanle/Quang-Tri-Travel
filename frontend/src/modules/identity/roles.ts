import type { UserRole } from "@/lib/domain";

/** All roles, lowest to highest privilege for display purposes. Mirrors the Prisma `UserRole` enum. */
export const AUTH_ROLES = ["USER", "PARTNER", "MODERATOR", "ADMIN"] as const;
export type AuthRole = (typeof AUTH_ROLES)[number];

// Compile-time guard: fails typecheck if AUTH_ROLES and the Prisma enum drift apart.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const rolesMatchPrisma: Same<AuthRole, UserRole> = true;
void rolesMatchPrisma;

/**
 * Roles a user effectively holds. A PARTNER keeps every USER capability (spec 001 FR-014).
 * ADMIN and MODERATOR are listed explicitly wherever they are allowed.
 */
const EFFECTIVE_ROLES: Record<AuthRole, readonly AuthRole[]> = {
  USER: ["USER"],
  PARTNER: ["PARTNER", "USER"],
  MODERATOR: ["MODERATOR"],
  ADMIN: ["ADMIN"]
};

export function isAuthRole(value: unknown): value is AuthRole {
  return typeof value === "string" && (AUTH_ROLES as readonly string[]).includes(value);
}

export function hasRole(role: AuthRole, required: AuthRole) {
  return EFFECTIVE_ROLES[role].includes(required);
}

export function hasAnyRole(role: AuthRole, allowed: readonly AuthRole[]) {
  return allowed.some((required) => hasRole(role, required));
}
