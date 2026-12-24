import { describe, expect, it } from "vitest";
import { catalogHref, dayDate, itineraryTotalCost, safeExternalUrl, stopCost, stopLabel, stopTime } from "./itinerary";
import type { ItineraryStop } from "./types";
import { formatVnd } from "@/lib/format";

const stop: ItineraryStop = {
  kind: "restaurant",
  slug: "bun-bo",
  name: "Bún bò",
  href: "/restaurants/bun-bo",
  arrivalAt: "2026-12-24T00:30:00Z",
  durationMinutes: 45,
  mealType: "BREAKFAST",
  cost: 50000,
  isCostKnown: true,
  image: null
};
const meal = (m: string) => `meal:${m}`;

describe("itinerary presenters", () => {
  it("shows arrival times in Vietnam time", () => {
    expect(stopTime(stop, "vi")).toBe("07:30");
    expect(stopTime(stop, "en")).toBe("7:30 AM");
    expect(stopTime({ arrivalAt: "nope" }, "vi")).toBe("");
  });

  it("labels meals and sightseeing", () => {
    expect(stopLabel(stop, meal, "Tham quan")).toBe("meal:BREAKFAST");
    expect(stopLabel({ kind: "place", mealType: null }, meal, "Tham quan")).toBe("Tham quan");
  });

  it("formats stop and total costs, with unknown prices", () => {
    expect(stopCost(stop, "vi", "Chưa rõ giá")).toBe(formatVnd(50000, "vi"));
    expect(stopCost({ ...stop, cost: null, isCostKnown: false }, "vi", "Chưa rõ giá")).toBe("Chưa rõ giá");
    expect(stopCost({ ...stop, kind: "place", mealType: null, cost: null }, "vi", "?")).toBeNull();
    expect(itineraryTotalCost({ totalCost: 250000, totalDistanceKm: 3, unknownCostStops: 1 }, "vi", "?")).toBe(
      formatVnd(250000, "vi")
    );
    expect(itineraryTotalCost({ totalCost: null, totalDistanceKm: 3, unknownCostStops: 0 }, "vi", "?")).toBe("?");
    expect(itineraryTotalCost({ totalCost: 0, totalDistanceKm: 3, unknownCostStops: 2 }, "vi", "?")).toBe("?");
  });

  it("formats day dates without shifting the day", () => {
    expect(dayDate("2026-12-24", "vi")).toBe("24/12/2026");
    expect(dayDate(null, "vi")).toBe("");
  });

  it("builds localized catalog links and safe external links", () => {
    expect(catalogHref({ kind: "place", slug: "a", href: "/places/a" })).toEqual({
      pathname: "/places/[slug]",
      params: { slug: "a" }
    });
    expect(catalogHref({ kind: "restaurant", slug: "b", href: "/restaurants/b" })?.pathname).toBe(
      "/restaurants/[slug]"
    );
    expect(catalogHref({ kind: "stay", slug: "c", href: null })).toBeNull();
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("https://maps.google.com/?q=x")).toBe("https://maps.google.com/?q=x");
  });
});
