// Client-safe display helpers for restaurant cards and pages: hide fields that carry no real information yet.

/**
 * The catalog importer (backend/app/seed/catalog_import.py) stores a generated stand-in description such as
 * "Nhà hàng ở Cửa Tùng – Vĩnh Linh. Thông tin chi tiết đang được cập nhật." until the owner writes a real one.
 * Showing it on every card reads like placeholder data, so it is treated as "no description".
 */
const PLACEHOLDER_SENTENCE = /thông tin chi tiết đang được cập nhật\.?$/iu;
const GENERATED_PREFIX = /^(nhà hàng|quán ăn vặt|quán cà phê) ở [^.]+\.$/iu;

/** The description worth showing, or `null` when it is empty or only the importer's generated placeholder. */
export function usefulDescription(description: string | null | undefined): string | null {
  const text = description?.normalize("NFC").replace(/\s+/g, " ").trim() ?? "";
  if (!text) return null;
  if (!PLACEHOLDER_SENTENCE.test(text)) return text;
  const rest = text.replace(PLACEHOLDER_SENTENCE, "").trim();
  if (!rest || GENERATED_PREFIX.test(rest)) return null;
  return rest;
}

/** True once at least one visitor has rated the place (older payloads without `ratingCount` fall back to the average). */
export function hasRating(restaurant: { ratingAverage: number; ratingCount?: number | null }): boolean {
  if (restaurant.ratingCount != null) return restaurant.ratingCount > 0 && restaurant.ratingAverage > 0;
  return restaurant.ratingAverage > 0;
}
