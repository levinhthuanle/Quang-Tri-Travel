/**
 * Presenters shared by the trip views (planner result, saved trip, history). A trip stop is either a meal at a
 * restaurant or a visit to a tourist place; places have no price, and real restaurants may have no price yet.
 */
import { formatVnd, type FormatLocale } from "@/lib/format";
import { areaName } from "@/modules/areas/shared";

type StopTarget = {
  kind?: "restaurant" | "place";
  restaurant?: { name: string; slug: string } | null;
  place?: { nameVi: string; nameEn: string | null; slug: string } | null;
};

type StopCost = StopTarget & { estimatedCost: number; isCostKnown?: boolean };

export function isPlaceStop(stop: StopTarget) {
  return stop.kind === "place" || (!stop.restaurant && Boolean(stop.place));
}

export function stopName(stop: StopTarget, locale: FormatLocale) {
  if (isPlaceStop(stop) && stop.place) return areaName(stop.place, locale);
  return stop.restaurant?.name ?? "";
}

/** Detail page of the stop: `/places/[slug]` for a place, `/restaurants/[slug]` for a restaurant. */
export function stopHref(stop: StopTarget) {
  if (isPlaceStop(stop) && stop.place) {
    return { pathname: "/places/[slug]" as const, params: { slug: stop.place.slug } };
  }
  return { pathname: "/restaurants/[slug]" as const, params: { slug: stop.restaurant?.slug ?? "" } };
}

/** Price of a stop, `unknownLabel` when the restaurant has no price yet, or null for a place (no price to show). */
export function stopCostLabel(stop: StopCost, locale: FormatLocale, unknownLabel: string) {
  if (isPlaceStop(stop)) return null;
  if (stop.isCostKnown === false) return unknownLabel;
  return formatVnd(stop.estimatedCost, locale);
}

/** Trip total: the known costs, or `unknownLabel` when nothing in the trip has a known price. */
export function totalCostLabel(
  totalCost: number,
  unknownCostStops: number,
  locale: FormatLocale,
  unknownLabel: string
) {
  return totalCost === 0 && unknownCostStops > 0 ? unknownLabel : formatVnd(totalCost, locale);
}
