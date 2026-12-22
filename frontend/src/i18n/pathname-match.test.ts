import { describe, expect, it } from "vitest";
import { localizedPath, matchPathname, splitLocale } from "./pathname-match";

describe("splitLocale", () => {
  it("treats unprefixed paths as Vietnamese", () => {
    expect(splitLocale("/quan-an")).toEqual({ locale: "vi", hasPrefix: false, rest: "/quan-an" });
    expect(splitLocale("/")).toEqual({ locale: "vi", hasPrefix: false, rest: "/" });
  });

  it("detects the /en prefix, including the bare /en root", () => {
    expect(splitLocale("/en/restaurants")).toEqual({ locale: "en", hasPrefix: true, rest: "/restaurants" });
    expect(splitLocale("/en")).toEqual({ locale: "en", hasPrefix: true, rest: "/" });
  });

  it("does not mistake paths that merely start with 'en'", () => {
    expect(splitLocale("/english-tours").locale).toBe("vi");
  });
});

describe("matchPathname", () => {
  it("resolves Vietnamese public URLs to internal routes with params", () => {
    expect(matchPathname("/quan-an/muc-nhay-bo-nhat-le")).toEqual({
      locale: "vi",
      hasPrefix: false,
      internal: "/restaurants/[slug]",
      params: { slug: "muc-nhay-bo-nhat-le" }
    });
    expect(matchPathname("/chuyen-di")?.internal).toBe("/tours");
  });

  it("resolves English public URLs", () => {
    expect(matchPathname("/en/trips/abc")).toMatchObject({ locale: "en", internal: "/tours/[id]", params: { id: "abc" } });
    expect(matchPathname("/en")).toMatchObject({ locale: "en", internal: "/" });
  });

  it("still resolves legacy English URLs without a prefix (as Vietnamese)", () => {
    expect(matchPathname("/restaurants")).toMatchObject({ locale: "vi", internal: "/restaurants" });
    expect(matchPathname("/favorites")).toMatchObject({ locale: "vi", internal: "/favorites" });
  });

  it("ignores a trailing slash and returns null for unknown paths", () => {
    expect(matchPathname("/ban-do/")?.internal).toBe("/map");
    expect(matchPathname("/khong-co-trang-nay")).toBeNull();
  });
});

describe("localizedPath", () => {
  it("builds Vietnamese URLs without prefix and English URLs with /en", () => {
    expect(localizedPath("/restaurants/[slug]", "vi", { slug: "bun-hen" })).toBe("/quan-an/bun-hen");
    expect(localizedPath("/restaurants/[slug]", "en", { slug: "bun-hen" })).toBe("/en/restaurants/bun-hen");
    expect(localizedPath("/", "en")).toBe("/en");
    expect(localizedPath("/", "vi")).toBe("/");
    expect(localizedPath("/login", "vi")).toBe("/dang-nhap");
  });

  it("round-trips with matchPathname", () => {
    const match = matchPathname("/en/trips/xyz");
    expect(match && localizedPath(match.internal, "vi", match.params)).toBe("/chuyen-di/xyz");
  });
});
