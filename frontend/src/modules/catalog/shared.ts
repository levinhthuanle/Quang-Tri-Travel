// Client-safe catalog presentation helpers (spec 008): the backend owns filtering and validation; this only normalizes
// URL search params so a malformed link renders the default list instead of a backend 422.
import { z } from "zod";
import { PRICE_RANGES, RESTAURANT_TYPES } from "@/lib/domain";

export type { RestaurantCard } from "@/lib/api/types";

const booleanParam = z
  .string()
  .optional()
  .transform((value) => (value === "true" ? "true" : value === "false" ? "false" : undefined));

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

export const restaurantListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default("").catch(""),
  area: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-z0-9-]*$/)
    .optional()
    .default("")
    .catch(""),
  type: z.preprocess(emptyToUndefined, z.enum(RESTAURANT_TYPES).optional()).catch(undefined),
  priceRange: z.preprocess(emptyToUndefined, z.enum(PRICE_RANGES).optional()).catch(undefined),
  vegetarian: booleanParam.catch(undefined),
  spicy: booleanParam.catch(undefined),
  minRating: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(5).optional()).catch(undefined),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional().default(1)).catch(1),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(48).optional().default(12)).catch(12)
});

export type RestaurantListQuery = z.infer<typeof restaurantListQuerySchema>;

export { hasRating, usefulDescription } from "./display";
