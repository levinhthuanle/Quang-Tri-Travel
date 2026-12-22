import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, formatRating, formatTime, formatVnd } from "./format";

// Intl may use non-breaking spaces; normalise them for readable assertions.
const plain = (value: string) => value.replace(/[  ]/g, " ");

describe("format", () => {
  it("formats VND for each locale", () => {
    expect(plain(formatVnd(1_200_000))).toBe("1.200.000 ₫");
    expect(plain(formatVnd(1_200_000, "en"))).toBe("₫1,200,000");
  });

  it("formats decimals with the locale separator", () => {
    expect(formatNumber(3.6)).toBe("3,6");
    expect(formatNumber(3.6, "en")).toBe("3.6");
  });

  it("shows the 'new' label when there is no rating", () => {
    expect(formatRating(0)).toBe("Mới");
    expect(formatRating(0, "en")).toBe("New");
    expect(formatRating(4.25, "en")).toBe("4.3");
    expect(formatRating(4.25)).toBe("4,3");
  });

  it("formats dates and times in Vietnam time", () => {
    const value = new Date("2026-12-11T00:30:00Z"); // 07:30 in Vietnam
    expect(formatDate(value)).toBe("11/12/2026");
    expect(formatDate(value, "en")).toBe("Dec 11, 2026");
    expect(formatTime(value)).toBe("07:30");
    expect(plain(formatTime(value, "en"))).toBe("7:30 AM");
  });
});
