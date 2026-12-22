import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/backend", () => ({ backend: {} }));

const { pickDailyItem } = await import("./home-data");

describe("pickDailyItem", () => {
  it("returns null for an empty pool", () => {
    expect(pickDailyItem([])).toBeNull();
  });

  it("is stable within a Vietnam calendar day and changes at Vietnam midnight", () => {
    const pool = ["a", "b", "c"];
    // 2026-12-13 00:30 and 23:30 Vietnam time (UTC+7) → same pick.
    const morning = pickDailyItem(pool, new Date("2026-12-12T17:30:00Z"));
    const night = pickDailyItem(pool, new Date("2026-12-13T16:30:00Z"));
    expect(morning).toBe(night);
    // 2026-12-14 00:30 Vietnam time → next item.
    const nextDay = pickDailyItem(pool, new Date("2026-12-13T17:30:00Z"));
    expect(pool.indexOf(nextDay!)).toBe((pool.indexOf(morning!) + 1) % pool.length);
  });
});
