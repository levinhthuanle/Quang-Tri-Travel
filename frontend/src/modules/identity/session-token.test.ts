import { beforeAll, describe, expect, it } from "vitest";
import { createSessionToken, newGuestSession, sessionMaxAge, verifySessionToken } from "./session-token";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-for-session-tokens-0123456789";
});

describe("session tokens", () => {
  it("issues guests as plain USERs with a random id", () => {
    const a = newGuestSession();
    const b = newGuestSession();
    expect(a).toMatchObject({ role: "USER", email: null, isGuest: true });
    expect(a.userId).toMatch(/^guest_[0-9a-f-]{36}$/);
    expect(a.userId).not.toBe(b.userId);
  });

  it("round-trips guest and account sessions", async () => {
    const guest = newGuestSession();
    expect(await verifySessionToken(await createSessionToken(guest))).toEqual(guest);
    const account = { userId: "u1", email: "an@example.com", role: "ADMIN" as const };
    expect(await verifySessionToken(await createSessionToken(account))).toEqual({ ...account, isGuest: false });
  });

  it("keeps guests for a year and accounts for a week", () => {
    expect(sessionMaxAge({ isGuest: true })).toBe(60 * 60 * 24 * 365);
    expect(sessionMaxAge({ isGuest: false })).toBe(60 * 60 * 24 * 7);
  });

  it("rejects tampered or missing tokens", async () => {
    const token = await createSessionToken(newGuestSession());
    expect(await verifySessionToken(`${token}x`)).toBeNull();
    expect(await verifySessionToken(undefined)).toBeNull();
  });
});
