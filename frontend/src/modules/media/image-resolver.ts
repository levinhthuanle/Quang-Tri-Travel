/**
 * Picks a display image for places and dishes. Pure: safe for client components.
 *
 * Order for a restaurant: stored image URL (seed/admin) -> demo food photo matched from name + tags -> default dish.
 * Real (non-demo) places without a photo should use `resolveRestaurantPhoto`, which returns `null` instead of a stock photo.
 * Alt text is the place or dish name itself (no English suffix), so it reads correctly in both languages.
 * Area cover images are handled by @/modules/areas (Area.coverImageUrl).
 */
export type ImageAssetKind = "area" | "food" | "restaurant";

export type ResolvedImageAsset = {
  src: string;
  alt: string;
  kind: ImageAssetKind;
  source: "exact" | "provided-url" | "fallback";
};

const ASSET_BASE_PATH = "/images/demo";

const foodFiles = [
  "Banana Sweet Soup.jpg",
  "Black Sesame Tea.jpg",
  "Che Ba Mau.jfif",
  "Chicken Noodle Soup.jfif",
  "Clam Lemongrass Soup.jpg",
  "Classic Banh Mi.jpg",
  "Coconut Coffee.jpg",
  "Coconut Jelly.jfif",
  "Egg Banh Mi.jpg",
  "Egg Coffee.jfif",
  "Fresh Herb Plate.jfif",
  "Garlic Prawns.jfif",
  "Grilled Pork Skewer.jpg",
  "Grilled Squid.jfif",
  "Herbal Tea.jfif",
  "Iced Tea.jpg",
  "Lotus Root Salad.jpg",
  "Mushroom Hotpot.jfif",
  "Pho Bo.jpg",
  "Robusta Filter Coffee.jpg",
  "Salt Coffee.jpg",
  "Soy Milk.jpg",
  "Sugarcane Juice.jpg",
  "Tofu Clay Pot.jfif"
] as const;

/** Keyword (Vietnamese without diacritics or English) -> demo dish photo. First match wins. */
const foodKeywordFallbacks: Array<[string[], string]> = [
  [["ca phe", "cafe", "coffee"], "Robusta Filter Coffee.jpg"],
  [["che", "dessert", "sweet", "rau cau"], "Che Ba Mau.jfif"],
  [["muc", "squid"], "Grilled Squid.jfif"],
  [["hai san", "seafood", "tom", "ghe", "prawn"], "Garlic Prawns.jfif"],
  [["hen", "clam", "ca kho", "canh chua"], "Clam Lemongrass Soup.jpg"],
  [["chay", "vegetarian", "dau hu", "tofu", "nam", "mushroom"], "Tofu Clay Pot.jfif"],
  [["banh mi"], "Classic Banh Mi.jpg"],
  [["nuong", "grill", "ga"], "Grilled Pork Skewer.jpg"],
  [["banh uot", "banh bot loc", "banh xeo", "cuon", "herb"], "Fresh Herb Plate.jfif"],
  [["chao", "bun", "pho", "banh canh", "noodle", "morning"], "Pho Bo.jpg"]
];

export const DEFAULT_FOOD_IMAGE_SRC = assetSrc("food", "Pho Bo.jpg");

const foodIndex = new Map(foodFiles.map((file) => [normalizeAssetKey(stripExtension(file)), assetSrc("food", file)]));

export function resolveFoodImage(input?: {
  name?: string | null;
  tags?: readonly string[] | null;
}): ResolvedImageAsset {
  const name = input?.name?.trim() ?? "";
  const exact = name ? foodIndex.get(normalizeAssetKey(name)) : undefined;
  if (exact) return { src: exact, alt: name, kind: "food", source: "exact" };

  const lookupText = ` ${normalizeAssetKey([name, ...(input?.tags ?? [])].filter(Boolean).join(" "))} `;
  const fallbackFile = foodKeywordFallbacks.find(([keywords]) =>
    keywords.some((keyword) => lookupText.includes(` ${normalizeAssetKey(keyword)} `))
  )?.[1];

  return {
    src: fallbackFile ? assetSrc("food", fallbackFile) : DEFAULT_FOOD_IMAGE_SRC,
    alt: name,
    kind: "food",
    source: "fallback"
  };
}

export function resolveRestaurantImage(input: {
  name: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  tags?: readonly string[] | null;
}): ResolvedImageAsset {
  const alt = input.imageAlt?.trim() || input.name;
  if (input.imageUrl && !isLegacySeedRestaurantUrl(input.imageUrl)) {
    return { src: input.imageUrl, alt, kind: "restaurant", source: "provided-url" };
  }
  const foodFallback = resolveFoodImage({ name: input.name, tags: input.tags });
  return { src: foodFallback.src, alt, kind: "restaurant", source: "fallback" };
}

/**
 * Like `resolveRestaurantImage`, but only demo data may borrow a stock dish photo: a real place without its own photo
 * returns `null` so the UI shows an honest name tile instead of a misleading picture (e.g. phở for a bánh ép shop).
 * `isDemo` must be explicitly `true` to allow the stock fallback; a missing flag counts as real data.
 */
export function resolveRestaurantPhoto(input: {
  name: string;
  isDemo?: boolean | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  tags?: readonly string[] | null;
}): ResolvedImageAsset | null {
  const resolved = resolveRestaurantImage(input);
  if (resolved.source === "provided-url" || input.isDemo === true) return resolved;
  return null;
}

function assetSrc(kind: "food", fileName: string) {
  return `${ASSET_BASE_PATH}/${kind}/${encodeURIComponent(fileName)}`;
}

function stripExtension(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "");
}

function normalizeAssetKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Placeholder URLs written by the original (pre-Về Quảng Trị) seed; never existed on disk. */
function isLegacySeedRestaurantUrl(url: string) {
  return url.startsWith("/images/demo/restaurants/");
}
