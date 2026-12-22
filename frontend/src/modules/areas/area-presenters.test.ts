import { describe, expect, it } from "vitest";
import { areaCoverImage, areaName, withAreaUiMetadata } from "./area-presenters";

const area = {
  nameVi: "Đông Hà – Thành cổ",
  nameEn: "Dong Ha – Ancient Citadel",
  coverImageUrl: "/images/areas/dong-ha-thanh-co/cover.jpg",
  coverImageAlt: "Cổng Thành cổ Quảng Trị"
};

describe("area presenters", () => {
  it("uses Vietnamese by default and English when available", () => {
    expect(areaName(area)).toBe("Đông Hà – Thành cổ");
    expect(areaName(area, "en")).toBe("Dong Ha – Ancient Citadel");
  });

  it("falls back to Vietnamese when the English name is missing", () => {
    expect(areaName({ nameVi: "Đảo Cồn Cỏ", nameEn: null }, "en")).toBe("Đảo Cồn Cỏ");
  });

  it("exposes the cover photo as the area image", () => {
    expect(areaCoverImage(area)).toEqual({
      src: "/images/areas/dong-ha-thanh-co/cover.jpg",
      alt: "Cổng Thành cổ Quảng Trị",
      kind: "area",
      source: "provided-url"
    });
  });

  it("adds display metadata without dropping fields", () => {
    const result = withAreaUiMetadata({ ...area, slug: "dong-ha-thanh-co" }, "en");
    expect(result.slug).toBe("dong-ha-thanh-co");
    expect(result.displayName).toBe("Dong Ha – Ancient Citadel");
    expect(result.backgroundImage.src).toBe(area.coverImageUrl);
  });
});
