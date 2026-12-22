import { describe, expect, it } from "vitest";
import { DEFAULT_FOOD_IMAGE_SRC, resolveFoodImage, resolveRestaurantImage } from "./image-resolver";

describe("image resolver", () => {
  it("uses the stored image URL and the stored alt text", () => {
    expect(
      resolveRestaurantImage({ name: "Mực Nháy Bờ Nhật Lệ", imageUrl: "/images/demo/food/Grilled%20Squid.jfif", imageAlt: "Mực nháy" })
    ).toEqual({ src: "/images/demo/food/Grilled%20Squid.jfif", alt: "Mực nháy", kind: "restaurant", source: "provided-url" });
  });

  it("uses the place name as alt text (no English suffix)", () => {
    expect(resolveRestaurantImage({ name: "Cà Phê Đồi Đỏ Khe Sanh" }).alt).toBe("Cà Phê Đồi Đỏ Khe Sanh");
  });

  it("matches Vietnamese dish keywords without diacritics", () => {
    expect(resolveRestaurantImage({ name: "Bún Hến Bến Sông Hiếu" }).src).toBe("/images/demo/food/Clam%20Lemongrass%20Soup.jpg");
    expect(resolveRestaurantImage({ name: "Cà Phê Hoa Đăng" }).src).toBe("/images/demo/food/Robusta%20Filter%20Coffee.jpg");
    expect(resolveFoodImage({ name: "Bánh mì pate chả" }).src).toBe("/images/demo/food/Classic%20Banh%20Mi.jpg");
  });

  it("matches whole words only ('che' must not match inside another word)", () => {
    expect(resolveFoodImage({ name: "Chester" }).src).toBe(DEFAULT_FOOD_IMAGE_SRC);
  });

  it("ignores legacy seed placeholder URLs and falls back to tags", () => {
    const image = resolveRestaurantImage({ name: "Unknown", imageUrl: "/images/demo/restaurants/x.jpg", tags: ["coffee"] });
    expect(image).toMatchObject({ source: "fallback", src: "/images/demo/food/Robusta%20Filter%20Coffee.jpg" });
  });

  it("resolves exact dish photos by name", () => {
    expect(resolveFoodImage({ name: "Pho Bo" })).toMatchObject({ source: "exact", alt: "Pho Bo" });
  });

  it("falls back to the default dish", () => {
    expect(resolveFoodImage()).toEqual({ src: DEFAULT_FOOD_IMAGE_SRC, alt: "", kind: "food", source: "fallback" });
  });
});
