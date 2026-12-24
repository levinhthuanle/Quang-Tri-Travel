import { describe, expect, it } from "vitest";
import { withFoodTourUiMetadata, withRestaurantUiMetadata } from "@/lib/api/ui-metadata";

describe("ui metadata mappers", () => {
  it("adds restaurant display image without removing existing fields", () => {
    const restaurant = withRestaurantUiMetadata({
      id: "chao-vat-giuong",
      name: "Cháo Vạt Giường Bến Sông Son",
      images: [{ url: "/images/demo/food/Chicken%20Noodle%20Soup.jfif", alt: "Cháo vạt giường" }],
      tags: [{ name: "noodle" }]
    });

    expect(restaurant.id).toBe("chao-vat-giuong");
    expect(restaurant.displayName).toBe("Cháo Vạt Giường Bến Sông Son");
    expect(restaurant.image).toMatchObject({
      src: "/images/demo/food/Chicken%20Noodle%20Soup.jfif",
      alt: "Cháo vạt giường",
      source: "provided-url"
    });
  });

  it("adds tour summary and nested UI metadata", () => {
    const tour = withFoodTourUiMetadata({
      id: "tour-1",
      area: {
        nameVi: "Khe Sanh – Đakrông",
        nameEn: "Khe Sanh – Dakrong",
        coverImageUrl: "/images/areas/khe-sanh-dakrong/cover.jpg",
        coverImageAlt: "Cầu treo Đakrông"
      },
      totalCost: 120000,
      totalDistanceKm: 4.5,
      totalTravelMinutes: 45,
      stops: [
        {
          restaurant: {
            name: "Cà Phê Đồi Đỏ Khe Sanh",
            tags: [{ name: "coffee" }]
          }
        }
      ]
    });

    expect(tour.summary).toEqual({
      totalCost: 120000,
      totalDistanceKm: 4.5,
      totalTravelMinutes: 45,
      stopCount: 1
    });
    expect(tour.area).toMatchObject({
      displayName: "Khe Sanh – Đakrông",
      backgroundImage: { src: "/images/areas/khe-sanh-dakrong/cover.jpg" }
    });
    expect(tour.stops?.[0].restaurant).toMatchObject({
      image: { kind: "restaurant" }
    });
  });

  it("keeps the backend's place and unknown-price counts and tolerates place stops", () => {
    const tour = withFoodTourUiMetadata({
      id: "tour-2",
      totalCost: 0,
      summary: { placeStops: 1, unknownCostStops: 1 },
      stops: [{ restaurant: { name: "Quán A" } }, { restaurant: null }]
    });

    expect(tour.summary).toEqual({
      totalCost: 0,
      totalDistanceKm: 0,
      totalTravelMinutes: 0,
      stopCount: 2,
      placeStops: 1,
      unknownCostStops: 1
    });
    expect(tour.stops?.[1].restaurant).toBeNull();
  });

  it("normalizes stale tour travel totals from saved leg distances", () => {
    const tour = withFoodTourUiMetadata({
      id: "tour-with-stale-time",
      totalDistanceKm: 3.15,
      totalTravelMinutes: 1,
      transportMode: "WALKING",
      stops: [
        {
          distanceFromPreviousKm: 3.15,
          estimatedTravelMinutes: 0
        }
      ]
    });

    expect(tour.totalTravelMinutes).toBe(27);
    expect(tour.summary.totalTravelMinutes).toBe(tour.totalTravelMinutes);
  });
});
