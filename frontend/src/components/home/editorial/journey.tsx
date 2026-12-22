import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { getPersonalBoard } from "@/modules/home";
import { Motion } from "./motion";
import { ChapterHead } from "./parts";

const ACTIONS = [
  { key: "plan", href: "/tour-generator" },
  { key: "eat", href: "/restaurants" },
  { key: "map", href: "/map" }
] as const;

/**
 * 06 · Set out. Three working entry points set as editorial columns (separated by the screen's seams, not boxed),
 * practical facts about getting here, and, once the visitor has saved something, their own trip.
 */
export async function Journey() {
  const locale = (await getLocale()) as AppLocale;
  const [t, personal] = await Promise.all([getTranslations("home.journey"), getPersonalBoard(locale)]);
  const hasPersonal = personal.favoriteCount > 0 || personal.tourCount > 0;

  return (
    <Motion
      as="section"
      className="px-[var(--sm-gutter)] pb-[clamp(6rem,12vw,10rem)] pt-[clamp(6rem,12vw,10rem)]"
      id="len-duong"
      labelledBy="len-duong-title"
      preset="reveal"
    >
      <ChapterHead chapter="journey" intro={t("lead")} title={t("title")} />

      <ul className="mt-16 grid border-t border-[var(--sm-seam)] md:mt-24 md:grid-cols-3">
        {ACTIONS.map((action, index) => (
          <li
            className={`border-b border-[var(--sm-seam)] py-10 md:border-b-0 md:px-8 md:py-12 ${index > 0 ? "md:border-l" : "md:pl-0"}`}
            data-sm-fade
            key={action.key}
          >
            <h3 className="sm-title text-[clamp(1.75rem,2.6vw,2.5rem)]">{t(`${action.key}.title`)}</h3>
            <p className="mt-4 max-w-[36ch] text-base leading-7 text-[var(--sm-ivory-2)]">{t(`${action.key}.body`)}</p>
            <Link
              className={
                index === 0
                  ? "mt-8 inline-flex min-h-12 items-center bg-[var(--sm-sand)] px-6 text-sm font-semibold text-[var(--sm-ink)] transition-colors hover:bg-[var(--sm-ivory)]"
                  : "sm-link mt-8 inline-block text-sm font-semibold text-[var(--sm-sand)]"
              }
              href={action.href}
            >
              {t(`${action.key}.cta`)}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-20 grid grid-cols-12 gap-x-6 gap-y-10">
        <div className="col-span-12 md:col-span-5">
          <h3 className="text-base font-semibold">{t("gettingThere")}</h3>
          <ul className="mt-4 space-y-3 text-base leading-7 text-[var(--sm-ivory-2)]">
            <li>{t("air")}</li>
            <li>{t("rail")}</li>
            <li>{t("road")}</li>
          </ul>
        </div>

        {hasPersonal ? (
          <div className="col-span-12 md:col-span-5 md:col-start-8">
            <h3 className="text-base font-semibold">{t("yours")}</h3>
            <ul className="mt-4 space-y-3 text-base">
              {personal.latestTour ? (
                <li>
                  <Link
                    className="sm-link"
                    href={{ pathname: "/tours/[id]", params: { id: personal.latestTour.id } }}
                  >
                    {t("latestTour", { title: personal.latestTour.title })}
                  </Link>
                </li>
              ) : null}
              {personal.tourCount > 0 ? (
                <li>
                  <Link className="sm-link" href="/tours">
                    {t("tours", { count: personal.tourCount })}
                  </Link>
                </li>
              ) : null}
              {personal.favoriteCount > 0 ? (
                <li>
                  <Link className="sm-link" href="/favorites">
                    {t("favorites", { count: personal.favoriteCount })}
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>
    </Motion>
  );
}
