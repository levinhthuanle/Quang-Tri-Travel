import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { HomeAreaCardView } from "@/modules/home";
import { AREA_THEMES, PROVINCE_OUTLINE, projectToTeaser, TEASER_ASPECT, THEMES } from "@/modules/home";
import { AtlasExplorer } from "./atlas-explorer";
import { Motion } from "./motion";
import { ChapterHead } from "./parts";

/** 05 · The atlas, on forest-green lacquer. Strings are resolved here so the client island ships no message files. */
export async function Atlas({ areas }: { areas: HomeAreaCardView[] }) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations({ locale, namespace: "home.atlas" });
  if (areas.length === 0) return null;

  const outline = PROVINCE_OUTLINE.map(([lat, lng]) => {
    const { x, y } = projectToTeaser(lat, lng);
    return `${(x * 1000).toFixed(1)},${(y * 1000).toFixed(1)}`;
  }).join(" ");

  return (
    <Motion
      as="section"
      className="bg-[var(--sm-green)] px-[var(--sm-gutter)] pb-[clamp(6rem,12vw,10rem)] pt-[clamp(6rem,12vw,10rem)]"
      id="ban-do"
      labelledBy="ban-do-title"
      preset="reveal"
    >
      <ChapterHead chapter="atlas" intro={t("intro")} title={t("title")} />

      <div className="mt-14 md:mt-20">
        <AtlasExplorer
          areas={areas.map((area) => {
            const { x, y } = projectToTeaser(area.latitude, area.longitude);
            return {
              slug: area.slug,
              name: area.name,
              summary: area.summary,
              placesLabel: t("places", { count: area.placeCount }),
              exploreLabel: t("explore", { area: area.name }),
              x,
              y,
              themes: AREA_THEMES[area.slug] ?? [],
              image: { src: area.image.src, alt: area.image.alt }
            };
          })}
          aspect={TEASER_ASPECT}
          labels={{
            filters: t("filtersLabel"),
            all: t("all"),
            map: t("mapLabel"),
            themes: Object.fromEntries(THEMES.map((theme) => [theme, t(`themes.${theme}`)]))
          }}
          outline={outline}
          themes={THEMES}
        />
      </div>

      <Link className="sm-link mt-14 inline-block text-base text-[var(--sm-sand)]" href="/map">
        {t("open")}
      </Link>
    </Motion>
  );
}
