/** Presenters for the itinerary card of the assistant (times, labels, costs, links). */
import { formatDate, formatTime, type FormatLocale } from "@/lib/format";
import { stopCostLabel, totalCostLabel } from "@/components/tours/tour-stop";
import type { AssistantItinerary, AssistantSource, ItineraryStop } from "./types";

/** Arrival time in Vietnam time ("07:30" / "7:30 AM"), or "" when the backend sent no valid time. */
export function stopTime(stop: Pick<ItineraryStop, "arrivalAt">, locale: FormatLocale) {
  if (!stop.arrivalAt || Number.isNaN(Date.parse(stop.arrivalAt))) return "";
  return formatTime(stop.arrivalAt, locale);
}

/** Meal label (enums.mealType) for a restaurant, the sightseeing label for a place or a restaurant without a meal. */
export function stopLabel(
  stop: Pick<ItineraryStop, "kind" | "mealType">,
  mealLabel: (mealType: NonNullable<ItineraryStop["mealType"]>) => string,
  sightseeing: string
) {
  return stop.kind === "restaurant" && stop.mealType ? mealLabel(stop.mealType) : sightseeing;
}

/** Price of a restaurant stop, `unknownLabel` when not known; null for a place (nothing to pay). */
export function stopCost(stop: ItineraryStop, locale: FormatLocale, unknownLabel: string) {
  return stopCostLabel(
    { kind: stop.kind, estimatedCost: stop.cost ?? 0, isCostKnown: stop.isCostKnown && stop.cost !== null },
    locale,
    unknownLabel
  );
}

export function itineraryTotalCost(summary: AssistantItinerary["summary"], locale: FormatLocale, unknownLabel: string) {
  if (summary.totalCost === null) return unknownLabel;
  return totalCostLabel(summary.totalCost, summary.unknownCostStops, locale, unknownLabel);
}

/** "24/12/2026" for a day's ISO date ("2026-12-24"), "" when missing. */
export function dayDate(date: string | null, locale: FormatLocale) {
  if (!date) return "";
  const value = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00+07:00` : date;
  return Number.isNaN(Date.parse(value)) ? "" : formatDate(value, locale);
}

export type CatalogHref =
  | { pathname: "/places/[slug]"; params: { slug: string } }
  | { pathname: "/restaurants/[slug]"; params: { slug: string } };

/** Localized detail page of a place/restaurant, or null (stays have no page: they open Google Maps). */
export function catalogHref(item: {
  kind: AssistantSource["kind"];
  slug: string;
  href: string | null;
}): CatalogHref | null {
  if (!item.href || !item.slug) return null;
  if (item.kind === "place") return { pathname: "/places/[slug]", params: { slug: item.slug } };
  if (item.kind === "restaurant") return { pathname: "/restaurants/[slug]", params: { slug: item.slug } };
  return null;
}

/** Only http(s) links from the model's data are opened (no javascript: URLs). */
export function safeExternalUrl(url: string | null | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}
