import type { AreaSummary } from "@/lib/api/types";
import type { ResolvedImageAsset } from "@/modules/media/shared";

export type AreaLocale = "vi" | "en";
export type { AreaSummary };

type Localizable = { nameVi: string; nameEn?: string | null };

/** Area name in the requested locale, falling back to Vietnamese (spec 001 FR-008). */
export function areaName(area: Localizable, locale: AreaLocale = "vi") {
  return locale === "en" && area.nameEn ? area.nameEn : area.nameVi;
}

export function areaCoverImage(area: Pick<AreaSummary, "nameVi" | "coverImageUrl" | "coverImageAlt">): ResolvedImageAsset {
  return {
    src: area.coverImageUrl,
    alt: area.coverImageAlt || area.nameVi,
    kind: "area",
    source: "provided-url"
  };
}

/** Used when a record has no area (e.g. legacy tours). */
export const DEFAULT_AREA_IMAGE: ResolvedImageAsset = {
  src: "/images/areas/dong-ha-thanh-co/cover.jpg",
  alt: "Quảng Trị",
  kind: "area",
  source: "fallback"
};

export type AreaUiMetadata = {
  displayName: string;
  backgroundImage: ResolvedImageAsset;
};

export function withAreaUiMetadata<T extends Pick<AreaSummary, "nameVi" | "nameEn" | "coverImageUrl" | "coverImageAlt">>(
  area: T,
  locale: AreaLocale = "vi"
): T & AreaUiMetadata {
  return { ...area, displayName: areaName(area, locale), backgroundImage: areaCoverImage(area) };
}
