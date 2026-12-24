import { describe, expect, it } from "vitest";
import { flagBadges, sourceHref } from "./review-flags";

describe("flagBadges", () => {
  it("keeps the flags an admin acts on, review first", () => {
    const badges = flagBadges(["source:wikipedia", "license:CC-BY-SA-4.0", "coords_unverified", "needs_review"]);
    expect(badges.map((badge) => badge.message)).toEqual(["needsReview", "coordsUnverified", "source"]);
    expect(badges[2].values).toEqual({ name: "Wikipedia" });
  });

  it("can include the other flags as raw text", () => {
    const badges = flagBadges(["license:CDLA-Permissive-2.0", "source:overture"], true);
    expect(badges.map((badge) => [badge.flag, badge.message])).toEqual([
      ["source:overture", "source"],
      ["license:CDLA-Permissive-2.0", null]
    ]);
    expect(flagBadges(undefined)).toEqual([]);
  });
});

describe("sourceHref", () => {
  it("links http(s) URLs only", () => {
    expect(sourceHref("https://vi.wikipedia.org/wiki/Th%C3%A0nh_c%E1%BB%95")).toContain("vi.wikipedia.org");
    expect(sourceHref("overture:08f2a")).toBeNull();
    expect(sourceHref("javascript:alert(1)")).toBeNull();
  });
});
