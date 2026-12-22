import { localized } from "@/i18n/localized";
import type { AppLocale } from "@/i18n/routing";
import { withRestaurantUiMetadata } from "@/lib/api/ui-metadata";
import { backend } from "@/lib/api/backend";
import { isInsideProvince, projectToTeaser } from "./map-projection";

/**
 * Presentation of GET /api/home (one backend call per request, memoized by `backend.home`).
 * The backend decides *what* to show (demo filter, featured/food selection, counts); this file only localizes,
 * picks the daily hero and projects map pins for the illustrative teaser.
 */

export type HomeImage = { src: string; alt: string; credit: string | null };

/** One featured area per calendar day (Vietnam time), stable within the day. */
export function pickDailyItem<T>(pool: readonly T[], now: Date = new Date()): T | null {
  if (pool.length === 0) return null;
  const vietnamDay = Math.floor((now.getTime() + 7 * 3_600_000) / 86_400_000);
  return pool[vietnamDay % pool.length];
}

export async function isShowingDemoData() {
  return (await backend.home()).showDemoData;
}

export async function getHeroArea(locale: AppLocale) {
  const { areas } = await backend.home();
  const featured = areas.filter((area) => area.isFeatured);
  const area = pickDailyItem(featured.length > 0 ? featured : areas);
  if (!area) return null;
  const name = localized(area, "name", locale);
  return {
    slug: area.slug,
    name: name.value,
    summary: localized(area, "summary", locale).value,
    isFallback: name.isFallback,
    image: { src: area.coverImageUrl, alt: area.coverImageAlt, credit: area.coverImageCredit } satisfies HomeImage
  };
}

export async function getAreaCards(locale: AppLocale) {
  const { areas } = await backend.home();
  return areas.map((area) => ({
    slug: area.slug,
    name: localized(area, "name", locale).value,
    summary: localized(area, "summary", locale).value,
    placeCount: area.placeCount,
    latitude: area.latitude,
    longitude: area.longitude,
    isFeatured: area.isFeatured,
    image: { src: area.coverImageUrl, alt: area.coverImageAlt, credit: area.coverImageCredit } satisfies HomeImage
  }));
}

export type HomeAreaCardView = Awaited<ReturnType<typeof getAreaCards>>[number];

export async function getPlaceBoards() {
  const { featured, food } = await backend.home();
  return { featured: featured.map(withRestaurantUiMetadata), food: food.map(withRestaurantUiMetadata) };
}

export type TeaserPin = { x: number; y: number; label?: string; slug?: string; kind: "area" | "place" };

export async function getMapTeaser(locale: AppLocale) {
  const { areas, mapPins } = await backend.home();
  const pins: TeaserPin[] = [
    ...mapPins
      .filter((pin) => isInsideProvince(pin.latitude, pin.longitude))
      .map((pin) => ({ ...projectToTeaser(pin.latitude, pin.longitude), kind: "place" as const })),
    ...areas.map((area) => ({
      ...projectToTeaser(area.latitude, area.longitude),
      kind: "area" as const,
      label: localized(area, "name", locale).value,
      slug: area.slug
    }))
  ];
  return { pins, placeCount: mapPins.length };
}

/** Personal strip; every visitor has one (guest mode). Never cached across requests. */
export async function getPersonalBoard(locale: AppLocale) {
  const personal = (await backend.home()).personal ?? { favoriteCount: 0, tourCount: 0, latestTour: null };
  const latest = personal.latestTour;
  return {
    favoriteCount: personal.favoriteCount,
    tourCount: personal.tourCount,
    latestTour: latest
      ? {
          id: latest.id,
          title: latest.title,
          areaName: latest.areaNameVi
            ? localized({ nameVi: latest.areaNameVi, nameEn: latest.areaNameEn }, "name", locale).value
            : null,
          image: latest.coverImageUrl ? { src: latest.coverImageUrl } : null,
          stopCount: latest.stopCount,
          totalCost: latest.totalCost,
          totalDistanceKm: latest.totalDistanceKm,
          totalTravelMinutes: latest.totalTravelMinutes
        }
      : null
  };
}
