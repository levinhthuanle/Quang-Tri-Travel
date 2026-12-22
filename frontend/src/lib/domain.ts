/**
 * Domain enums as string unions (formerly imported from @prisma/client). Values match the backend
 * (backend/app/models/enums.py) and the message keys in messages/<locale>/enums.json.
 */
export const RESTAURANT_TYPES = ["STREET_FOOD", "LOCAL_EATERY", "RESTAURANT", "CAFE", "MARKET_STALL", "DESSERT_SHOP"] as const;
export const PRICE_RANGES = ["BUDGET", "MODERATE", "PREMIUM"] as const;
export const TRANSPORT_MODES = ["WALKING", "BICYCLE", "MOTORBIKE", "CAR", "PUBLIC_TRANSIT"] as const;
export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "SNACK", "DINNER", "COFFEE", "NIGHT"] as const;
export const REVIEW_STATUSES = ["PENDING", "PUBLISHED", "HIDDEN", "FLAGGED"] as const;
export const TOUR_STATUSES = ["DRAFT", "SAVED", "COMPLETED", "ARCHIVED"] as const;
export const USER_ROLES = ["USER", "PARTNER", "MODERATOR", "ADMIN"] as const;

export type RestaurantType = (typeof RESTAURANT_TYPES)[number];
export type PriceRange = (typeof PRICE_RANGES)[number];
export type TransportMode = (typeof TRANSPORT_MODES)[number];
export type MealType = (typeof MEAL_TYPES)[number];
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type TourStatus = (typeof TOUR_STATUSES)[number];
export type UserRole = (typeof USER_ROLES)[number];

/** Object form for code that used Prisma enums as values, e.g. `RestaurantType.CAFE`. */
const asEnum = <T extends readonly string[]>(values: T) =>
  Object.fromEntries(values.map((value) => [value, value])) as { [K in T[number]]: K };

export const RestaurantType = asEnum(RESTAURANT_TYPES);
export const PriceRange = asEnum(PRICE_RANGES);
export const TransportMode = asEnum(TRANSPORT_MODES);
export const MealType = asEnum(MEAL_TYPES);
export const ReviewStatus = asEnum(REVIEW_STATUSES);
export const TourStatus = asEnum(TOUR_STATUSES);
export const UserRole = asEnum(USER_ROLES);
