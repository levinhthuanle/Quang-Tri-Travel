import { describe, expect, it } from "vitest";
import { localized } from "./localized";

const area = { nameVi: "Đảo Cồn Cỏ", nameEn: "Con Co Island", summaryVi: "Hòn đảo tiền tiêu", summaryEn: null };

describe("localized", () => {
  it("returns Vietnamese for vi", () => {
    expect(localized(area, "name", "vi")).toEqual({ value: "Đảo Cồn Cỏ", isFallback: false });
  });

  it("returns English when available", () => {
    expect(localized(area, "name", "en")).toEqual({ value: "Con Co Island", isFallback: false });
  });

  it("falls back to Vietnamese and flags it when English is missing or blank", () => {
    expect(localized(area, "summary", "en")).toEqual({ value: "Hòn đảo tiền tiêu", isFallback: true });
    expect(localized({ nameVi: "A", nameEn: "  " }, "name", "en").isFallback).toBe(true);
  });
});
