import { describe, expect, it } from "vitest";
import {
  withFoodTourUiMetadata,
  withRestaurantUiMetadata
} from "@/lib/api/ui-metadata";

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
        nameVi: "Phong Nha – Kẻ Bàng",
        nameEn: "Phong Nha – Ke Bang",
        coverImageUrl: "/images/areas/phong-nha-ke-bang/cover.jpg",
        coverImageAlt: "Động Phong Nha"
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
      displayName: "Phong Nha – Kẻ Bàng",
      backgroundImage: { src: "/images/areas/phong-nha-ke-bang/cover.jpg" }
    });
    expect(tour.stops?.[0].restaurant).toMatchObject({
      image: { kind: "restaurant" }
    });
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
