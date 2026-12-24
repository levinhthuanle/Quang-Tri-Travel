import { describe, expect, it } from "vitest";
import { hasRating, usefulDescription } from "./display";

describe("usefulDescription", () => {
  it("hides the importer's generated placeholder for every category", () => {
    expect(usefulDescription("Nhà hàng ở Cửa Tùng – Vĩnh Linh. Thông tin chi tiết đang được cập nhật.")).toBeNull();
    expect(usefulDescription("Quán ăn vặt ở Đông Hà – Thành cổ. Thông tin chi tiết đang được cập nhật.")).toBeNull();
    expect(usefulDescription("  Quán cà phê ở Khe Sanh.   Thông tin chi tiết đang được cập nhật  ")).toBeNull();
  });

  it("matches decomposed (NFD) Vietnamese text too", () => {
    expect(usefulDescription("Nhà hàng ở Cồn Cỏ. Thông tin chi tiết đang được cập nhật.".normalize("NFD"))).toBeNull();
  });

  it("keeps real text and strips only a trailing placeholder sentence", () => {
    expect(usefulDescription("Bánh lọc gói lá chuối, nhân tôm thịt.")).toBe("Bánh lọc gói lá chuối, nhân tôm thịt.");
    expect(usefulDescription("Bánh ép giòn, chấm nước mắm. Thông tin chi tiết đang được cập nhật.")).toBe(
      "Bánh ép giòn, chấm nước mắm."
    );
  });

  it("treats empty values as no description", () => {
    expect(usefulDescription("")).toBeNull();
    expect(usefulDescription("   ")).toBeNull();
    expect(usefulDescription(null)).toBeNull();
    expect(usefulDescription(undefined)).toBeNull();
  });
});

describe("hasRating", () => {
  it("needs at least one rating", () => {
    expect(hasRating({ ratingAverage: 0, ratingCount: 0 })).toBe(false);
    expect(hasRating({ ratingAverage: 4.5, ratingCount: 0 })).toBe(false);
    expect(hasRating({ ratingAverage: 4.5, ratingCount: 3 })).toBe(true);
  });

  it("falls back to the average when the count is missing", () => {
    expect(hasRating({ ratingAverage: 0 })).toBe(false);
    expect(hasRating({ ratingAverage: 4.2 })).toBe(true);
  });
});
