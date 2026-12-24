import { describe, expect, it, vi } from "vitest";
import { buildRobots, buildSitemap } from "./seo";

const base = new URL("https://vequangtri.example");

describe("sitemap", () => {
  it("lists static and dynamic pages in both locales with hreflang alternates", async () => {
    const sitemap = await buildSitemap(
      { placeSlugs: async () => ["thanh-co"], restaurantSlugs: async () => ["bia-to-quan", "bia-to-quan"] },
      base
    );
    const urls = sitemap.map((entry) => entry.url);
    expect(urls).toContain("https://vequangtri.example");
    expect(urls).toContain("https://vequangtri.example/en");
    expect(urls).toContain("https://vequangtri.example/dia-diem/thanh-co");
    expect(urls).toContain("https://vequangtri.example/en/places/thanh-co");
    expect(urls).toContain("https://vequangtri.example/quan-an/bia-to-quan");
    expect(urls).toContain("https://vequangtri.example/en/restaurants/bia-to-quan");
    expect(urls).toContain("https://vequangtri.example/ban-do");
    expect(urls).toContain("https://vequangtri.example/en/tour-generator");
    expect(urls.filter((url) => url.endsWith("/bia-to-quan"))).toHaveLength(2);

    const place = sitemap.find((entry) => entry.url.endsWith("/dia-diem/thanh-co"));
    expect(place?.alternates?.languages).toEqual({
      vi: "https://vequangtri.example/dia-diem/thanh-co",
      en: "https://vequangtri.example/en/places/thanh-co",
      "x-default": "https://vequangtri.example/dia-diem/thanh-co"
    });
  });

  it("keeps the static pages when the backend is down", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failing = async () => {
      throw new Error("ECONNREFUSED");
    };
    const sitemap = await buildSitemap({ placeSlugs: failing, restaurantSlugs: failing }, base);
    expect(sitemap).toHaveLength(16); // 8 static pages × 2 locales
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("robots", () => {
  it("disallows private and API routes in both locales and points at the sitemap", () => {
    const robots = buildRobots(base);
    const rule = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    expect(rule.disallow).toEqual(expect.arrayContaining(["/api/", "/admin", "/en/admin", "/ho-so", "/en/profile"]));
    expect(robots.sitemap).toBe("https://vequangtri.example/sitemap.xml");
  });
});
