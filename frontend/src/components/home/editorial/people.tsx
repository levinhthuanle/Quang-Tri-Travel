import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { formatRating } from "@/lib/format";
import { areaName } from "@/modules/areas/shared";
import { DISHES, EDITORIAL_PHOTOS, getPlaceBoards, photoCredit } from "@/modules/home";
import { Motion } from "./motion";
import { ChapterHead, Plate } from "./parts";

/**
 * 04 · People. The page's one ivory passage (eggshell inlay): crafts, faith and kitchens. The food list is set as
 * type, because no free photograph of these dishes exists yet; real places (demo data today) follow it.
 */
export async function People() {
  const locale = (await getLocale()) as AppLocale;
  const [t, tCommon, boards] = await Promise.all([
    getTranslations("home.culture"),
    getTranslations("common"),
    getPlaceBoards()
  ]);
  const boats = EDITORIAL_PHOTOS.basketBoats;
  const laVang = EDITORIAL_PHOTOS.laVang;
  const places = boards.featured.slice(0, 4);

  return (
    <Motion
      as="section"
      className="bg-[var(--sm-ivory)] px-[var(--sm-gutter)] pb-[clamp(6rem,12vw,10rem)] pt-[clamp(6rem,12vw,10rem)] text-[var(--sm-ink)]"
      id="con-nguoi"
      labelledBy="con-nguoi-title"
      preset="reveal"
    >
      <ChapterHead chapter="culture" inverse title={t("title")} />

      <div className="mt-16 grid grid-cols-12 gap-x-6 gap-y-12 md:mt-24">
        <Plate
          alt={t("boatsCaption")}
          caption={t("boatsCaption")}
          className="col-span-12 md:col-span-8"
          credit={tCommon("photoCredit", { credit: photoCredit(boats) })}
          frameClassName="aspect-[16/10]"
          inverse
          sizes="(min-width: 768px) 64vw, 100vw"
          src={boats.src}
        />
        <p className="sm-lead col-span-12 self-end text-[clamp(1.25rem,1.9vw,1.625rem)] md:col-span-4" data-sm-fade>
          {t("boats")}
        </p>

        <p className="sm-lead col-span-12 self-center text-[clamp(1.25rem,1.9vw,1.625rem)] md:col-span-4 md:col-start-2" data-sm-fade>
          {t("laVang")}
        </p>
        <Plate
          alt={t("laVangCaption")}
          caption={t("laVangCaption")}
          className="col-span-10 col-start-3 md:col-span-5 md:col-start-7"
          credit={tCommon("photoCredit", { credit: photoCredit(laVang) })}
          drift
          frameClassName="aspect-[4/5]"
          inverse
          sizes="(min-width: 768px) 40vw, 84vw"
          src={laVang.src}
        />

        <blockquote className="col-span-12 border-l border-[var(--sm-cinnabar)] pl-6 md:col-span-8 md:col-start-3">
          <p className="sm-title text-[clamp(1.75rem,3.4vw,3rem)]" data-sm-fade>
            {t("highlands")}
          </p>
        </blockquote>
      </div>

      <div className="mt-28 grid grid-cols-12 gap-x-6 md:mt-40">
        <div className="col-span-12 md:col-span-4">
          <h3 className="sm-title text-[clamp(2rem,3.6vw,3.25rem)]" data-sm-split>
            {t("foodTitle")}
          </h3>
          <p className="mt-5 max-w-[40ch] text-base leading-7 text-[#2f3639]" data-sm-fade>
            {t("foodIntro")}
          </p>
        </div>

        <ul className="col-span-12 mt-10 border-t border-[var(--sm-ink)]/20 md:col-span-7 md:col-start-6 md:mt-0">
          {DISHES.map((dish) => (
            <li
              className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-2 border-b border-[var(--sm-ink)]/20 py-6 md:grid-cols-[minmax(0,15rem)_1fr_auto]"
              data-sm-fade
              key={dish}
            >
              <span className="sm-title text-[clamp(1.5rem,2.4vw,2.125rem)]">{t(`dishes.${dish}.name`)}</span>
              <span className="text-sm text-[var(--sm-cinnabar)] md:order-3">{t(`dishes.${dish}.place`)}</span>
              <span className="col-span-2 text-base leading-7 text-[#2f3639] md:col-span-1">{t(`dishes.${dish}.line`)}</span>
            </li>
          ))}
        </ul>
      </div>

      {places.length > 0 ? (
        <div className="mt-20 grid grid-cols-12 gap-x-6">
          <h3 className="col-span-12 text-base font-semibold md:col-span-4">{t("placesTitle")}</h3>
          <ul className="col-span-12 mt-4 md:col-span-7 md:col-start-6 md:mt-0">
            {places.map((place) => (
              <li key={place.id}>
                <Link
                  className="group flex items-baseline justify-between gap-6 border-b border-[var(--sm-ink)]/15 py-3"
                  href={{ pathname: "/restaurants/[slug]", params: { slug: place.slug } }}
                  prefetch={false}
                >
                  <span className="underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
                    {place.name}
                  </span>
                  <span className="shrink-0 text-sm text-[#4a4f52]">
                    {areaName(place.area, locale)}, {formatRating(place.ratingAverage, locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            className="col-span-12 mt-6 w-fit text-sm font-semibold underline underline-offset-4 md:col-start-6"
            href="/restaurants"
          >
            {t("allPlaces")}
          </Link>
        </div>
      ) : null}
    </Motion>
  );
}
