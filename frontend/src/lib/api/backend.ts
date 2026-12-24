import { cache } from "react";
import { apiGet, apiGetOrNull } from "./server";
import { withFoodTourUiMetadata, withRestaurantUiMetadata } from "./ui-metadata";
import type {
  ActiveArea,
  PlaceCard,
  PlaceDetail,
  StayCard,
  FavoriteEntry,
  HomePayload,
  Paginated,
  RestaurantCard,
  RestaurantDetail,
  SafeUser,
  TourDetail,
  TourListItem
} from "./types";

/**
 * Typed calls to the backend for Server Components. Each is memoized per request (React cache), so a page and its
 * generateMetadata share one HTTP call. Restaurants and tours gain the same UI metadata the old services added
 * (display name, resolved image, normalized tour summary).
 */
export type RestaurantListParams = Partial<
  Record<
    "q" | "area" | "type" | "priceRange" | "vegetarian" | "spicy" | "minRating" | "page" | "limit",
    string | number
  >
>;

export type AdminContentListParams = {
  q?: string;
  areaId?: string;
  active?: string;
  review?: string;
  source?: string;
  page?: number;
  limit?: number;
};

export const backend = {
  me: cache(async () => (await apiGet<{ user: SafeUser }>("/auth/me")).user),
  home: cache(() => apiGet<HomePayload>("/home")),
  areas: cache(() => apiGet<ActiveArea[]>("/areas")),
  places: {
    list: cache((area?: string) => apiGet<PlaceCard[]>("/places", area ? { area } : undefined)),
    get: cache((slug: string) => apiGetOrNull<PlaceDetail>(`/places/${encodeURIComponent(slug)}`))
  },
  stays: cache(() => apiGet<StayCard[]>("/stays")),
  restaurants: {
    list: async (params: RestaurantListParams) => {
      const page = await apiGet<Paginated<RestaurantCard>>("/restaurants", params);
      return { ...page, items: page.items.map(withRestaurantUiMetadata) };
    },
    map: cache(async (limit: number = 80) =>
      (await apiGet<RestaurantCard[]>("/restaurants/map", { limit })).map(withRestaurantUiMetadata)
    ),
    get: cache(async (slug: string) => {
      const restaurant = await apiGetOrNull<RestaurantDetail>(`/restaurants/${encodeURIComponent(slug)}`);
      if (!restaurant) return null;
      // No photo of the place yet: its first menu page is a truer cover than a generic food illustration.
      const cover = restaurant.images.length > 0 ? restaurant.images : (restaurant.menuImages ?? []).slice(0, 1);
      return { ...withRestaurantUiMetadata({ ...restaurant, images: cover }), images: restaurant.images };
    })
  },
  favorites: cache(() => apiGet<FavoriteEntry[]>("/favorites")),
  tours: {
    list: cache(async () => (await apiGet<TourListItem[]>("/food-tours")).map(withFoodTourUiMetadata)),
    get: cache(async (id: string) => {
      const tour = await apiGetOrNull<TourDetail>(`/food-tours/${encodeURIComponent(id)}`);
      return tour ? withFoodTourUiMetadata(tour) : null;
    })
  },
  admin: {
    dashboard: () => apiGet<unknown>("/admin/dashboard"),
    restaurants: (params: { q?: string; page?: number; limit?: number }) =>
      apiGet<unknown>("/admin/restaurants", params),
    users: (params: { q?: string; page?: number; limit?: number }) => apiGet<unknown>("/admin/users", params),
    reviews: (params: { q?: string; page?: number; limit?: number }) => apiGet<unknown>("/admin/reviews", params),
    areas: () => apiGet<unknown>("/admin/areas"),
    enums: () => apiGet<unknown>("/admin/enums"),
    // Content admin (places, stays, restaurant detail, area text); shapes in components/admin/content/types.ts.
    content: {
      list: <T>(resource: "places" | "stays" | "restaurants", params: AdminContentListParams) =>
        apiGet<T>(`/admin/${resource}`, params),
      get: <T>(resource: "places" | "stays" | "restaurants" | "areas", id: string) =>
        apiGetOrNull<T>(`/admin/${resource}/${encodeURIComponent(id)}`)
    }
  }
};
