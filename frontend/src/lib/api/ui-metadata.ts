import { withAreaUiMetadata, type AreaSummary, type AreaUiMetadata } from "@/modules/areas/shared";
import { resolveRestaurantImage, type ResolvedImageAsset } from "@/modules/media/shared";
import { estimateTravelMinutes } from "@/modules/routing/shared";

type AreaLike = Pick<AreaSummary, "nameVi" | "nameEn" | "coverImageUrl" | "coverImageAlt">;

type RestaurantLike = {
  name: string;
  images?: ReadonlyArray<{
    url: string;
    alt: string;
  }>;
  tags?: ReadonlyArray<{
    name: string;
  }>;
};

type FoodTourLike = {
  area?: AreaLike | null;
  totalCost?: number;
  totalDistanceKm?: number;
  totalTravelMinutes?: number;
  transportMode?: "WALKING" | "BICYCLE" | "MOTORBIKE" | "CAR" | "PUBLIC_TRANSIT";
  summary?: { placeStops?: number; unknownCostStops?: number };
  stops?: ReadonlyArray<{
    distanceFromPreviousKm?: number;
    estimatedTravelMinutes?: number;
    restaurant?: RestaurantLike | null;
  }>;
};

export type RestaurantUiMetadata = {
  displayName: string;
  image: ResolvedImageAsset;
};

export type FoodTourUiMetadata = {
  summary: {
    totalCost: number;
    totalDistanceKm: number;
    totalTravelMinutes: number;
    stopCount: number;
    /** Kept from the backend summary: sightseeing stops and restaurant stops without a known price. */
    placeStops?: number;
    unknownCostStops?: number;
  };
};

export function withRestaurantUiMetadata<T extends RestaurantLike>(restaurant: T): T & RestaurantUiMetadata {
  const image = restaurant.images?.[0];

  return {
    ...restaurant,
    displayName: restaurant.name,
    image: resolveRestaurantImage({
      name: restaurant.name,
      imageAlt: image?.alt,
      imageUrl: image?.url,
      tags: restaurant.tags?.map((tag) => tag.name) ?? []
    })
  };
}

/** `area` gains `displayName` + `backgroundImage`; `null`/`undefined` stay as they are. */
type WithAreaMetadata<T> = T extends { area?: infer A }
  ? Omit<T, "area"> & { area: A extends AreaLike ? A & AreaUiMetadata : A }
  : T;

export function withFoodTourUiMetadata<T extends FoodTourLike>(tour: T): WithAreaMetadata<T> & FoodTourUiMetadata {
  const totalTravelMinutes = normalizedTravelMinutes(tour);

  const mapped = {
    ...tour,
    totalTravelMinutes,
    area: tour.area ? withAreaUiMetadata(tour.area) : tour.area,
    stops: tour.stops?.map((stop) => ({
      ...stop,
      restaurant: stop.restaurant ? withRestaurantUiMetadata(stop.restaurant) : stop.restaurant
    })),
    summary: {
      ...(tour.summary?.placeStops === undefined ? {} : { placeStops: tour.summary.placeStops }),
      ...(tour.summary?.unknownCostStops === undefined ? {} : { unknownCostStops: tour.summary.unknownCostStops }),
      totalCost: tour.totalCost ?? 0,
      totalDistanceKm: tour.totalDistanceKm ?? 0,
      totalTravelMinutes,
      stopCount: tour.stops?.length ?? 0
    }
  };

  // TypeScript cannot follow the generic spread + conditional area mapping; the shape is asserted by tests.
  return mapped as unknown as WithAreaMetadata<T> & FoodTourUiMetadata;
}

function normalizedTravelMinutes(tour: FoodTourLike) {
  const storedTotal = tour.totalTravelMinutes ?? 0;
  const mode = normalizedTransportMode(tour.transportMode);
  if (!mode || !tour.stops?.length) return storedTotal;

  const recalculatedFromLegs = tour.stops.reduce((total, stop) => {
    const storedLegMinutes = stop.estimatedTravelMinutes ?? 0;
    const distanceKm = stop.distanceFromPreviousKm ?? 0;
    const distanceBasedMinutes = distanceKm > 0 ? estimateTravelMinutes(distanceKm, mode) : 0;
    return total + Math.max(storedLegMinutes, distanceBasedMinutes);
  }, 0);

  return Math.max(storedTotal, recalculatedFromLegs);
}

function normalizedTransportMode(
  mode?: FoodTourLike["transportMode"]
): "WALKING" | "BICYCLE" | "MOTORBIKE" | "CAR" | undefined {
  if (!mode) return undefined;
  if (mode === "PUBLIC_TRANSIT") return "MOTORBIKE";
  return mode;
}
