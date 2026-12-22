import { jwtVerify, SignJWT } from "jose";
import { AUTH_SESSION_SECONDS, GUEST_SESSION_SECONDS } from "./constants";
import { isAuthRole, type AuthRole } from "./roles";

/**
 * Session JWT helpers with no Next.js runtime imports, shared by src/proxy.ts and server code.
 * A guest session (isGuest: true) is issued automatically to every visitor: no sign-in needed (guest mode).
 */
export type AuthSession = {
  userId: string;
  /** null for accounts without an email (guests, Zalo-only accounts). */
  email: string | null;
  role: AuthRole;
  /** true for the automatic anonymous identity; false/absent for real accounts. */
  isGuest?: boolean;
};

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not configured.");
  return new TextEncoder().encode(secret);
}

export function sessionMaxAge(session: Pick<AuthSession, "isGuest">) {
  return session.isGuest ? GUEST_SESSION_SECONDS : AUTH_SESSION_SECONDS;
}

export async function createSessionToken(session: AuthSession) {
  return new SignJWT({ ...session, isGuest: Boolean(session.isGuest) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${sessionMaxAge(session)}s`)
    .sign(getAuthSecret());
}

export async function verifySessionToken(token?: string | null): Promise<AuthSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getAuthSecret());
    if (
      typeof payload.userId !== "string" ||
      !(typeof payload.email === "string" || payload.email === null) ||
      !isAuthRole(payload.role)
    ) {
      return null;
    }
    return { userId: payload.userId, email: payload.email, role: payload.role, isGuest: payload.isGuest === true };
  } catch {
    return null;
  }
}

/** A brand-new guest identity: role USER, random id, no database row until the guest saves something. */
export function newGuestSession(): AuthSession {
  return { userId: `guest_${crypto.randomUUID()}`, email: null, role: "USER", isGuest: true };
}
