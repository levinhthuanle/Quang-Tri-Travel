import { describe, expect, it } from "vitest";
import { stopCostLabel, stopHref, stopName, totalCostLabel } from "./tour-stop";

const placeStop = {
  kind: "place" as const,
  restaurant: null,
  place: { nameVi: "Thành Cổ Quảng Trị", nameEn: "Quang Tri Citadel", slug: "thanh-co-quang-tri" },
  estimatedCost: 0,
  isCostKnown: false
};
const restaurantStop = {
  kind: "restaurant" as const,
  restaurant: { name: "Camon Coffee", slug: "camon-coffee" },
  place: null,
  estimatedCost: 0,
  isCostKnown: false
};

describe("tour stop presenters", () => {
  it("names and links a place stop to its place page", () => {
    expect(stopName(placeStop, "vi")).toBe("Thành Cổ Quảng Trị");
    expect(stopName(placeStop, "en")).toBe("Quang Tri Citadel");
    expect(stopHref(placeStop)).toEqual({ pathname: "/places/[slug]", params: { slug: "thanh-co-quang-tri" } });
    expect(stopHref(restaurantStop)).toEqual({ pathname: "/restaurants/[slug]", params: { slug: "camon-coffee" } });
  });

  it("shows no price for places and 'unknown' for restaurants without one", () => {
    expect(stopCostLabel(placeStop, "vi", "Chưa rõ giá")).toBeNull();
    expect(stopCostLabel(restaurantStop, "vi", "Chưa rõ giá")).toBe("Chưa rõ giá");
    expect(stopCostLabel({ ...restaurantStop, estimatedCost: 90000, isCostKnown: true }, "vi", "?")).toContain(
      "90.000"
    );
  });

  it("labels a trip total with no known price as unknown", () => {
    expect(totalCostLabel(0, 2, "vi", "Chưa rõ giá")).toBe("Chưa rõ giá");
    expect(totalCostLabel(0, 0, "vi", "Chưa rõ giá")).toContain("0");
    expect(totalCostLabel(50000, 1, "vi", "Chưa rõ giá")).toContain("50.000");
  });
});
