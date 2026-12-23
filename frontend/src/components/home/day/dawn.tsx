import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/common/brand-logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { brand } from "@/config/brand";
import { getPathname, Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { PlaceCard } from "@/lib/api/types";
import { areaName } from "@/modules/areas/shared";
import { StripControls } from "./strip-controls";

/** 06:00 · Where to go. The opening frame (LCP photo, working search) and the places you will pass. */
export async function Dawn({ places, isSignedIn }: { places: PlaceCard[]; isSignedIn: boolean }) {
  const locale = (await getLocale()) as AppLocale;
  const [t, tNav] = await Promise.all([getTranslations("home.dawn"), getTranslations("home.nav")]);
  const searchAction = getPathname({ href: "/restaurants", locale });

  return (
    <section aria-labelledby="dawn-title" className="day-dawn" data-hour="dawn" id="sang">
      <div className="relative isolate flex min-h-[92svh] flex-col overflow-hidden text-white">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-x-0 -top-[6%] h-[112%]" data-drift>
            <Image alt={t("photo")} className="object-cover" fill priority quality={60} sizes="100vw" src="/images/day/dawn-rao-quan.jpg" />
          </div>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(28_37_48/0.45)_0%,rgb(28_37_48/0)_30%,rgb(28_37_48/0.1)_55%,rgb(28_37_48/0.7)_100%)]" />
        </div>

        <nav aria-label={tNav("label")} className="flex items-center gap-5 px-[var(--d-gutter)] py-5">
          <Link aria-label={tNav("home")} className="flex items-center gap-3" href="/">
            <BrandLogo className="size-9" priority />
            <span className="d-title hidden text-xl sm:inline">{brand.name}</span>
          </Link>
          <ol className="ml-auto hidden items-center gap-6 text-sm md:flex">
            {(["dawn", "noon", "dusk"] as const).map((hour, i) => (
              <li key={hour}>
                <a className="underline-offset-4 hover:underline" href={["#sang", "#trua", "#chieu"][i]}>
                  {tNav(hour)}
                </a>
              </li>
            ))}
          </ol>
          <div className="ml-auto flex items-center gap-4 text-sm md:ml-4">
            <Link className="hidden underline-offset-4 hover:underline sm:inline" href="/restaurants">
              {tNav("places")}
            </Link>
            <Link className="hidden underline-offset-4 hover:underline sm:inline" href="/map">
              {tNav("map")}
            </Link>
            <LanguageSwitcher className="text-content" isSignedIn={isSignedIn} />
          </div>
        </nav>

        <div className="mt-auto grid gap-8 px-[var(--d-gutter)] pb-12 md:grid-cols-[1fr_minmax(0,24rem)] md:items-end md:pb-16">
          <div>
            <p className="d-rise flex items-baseline gap-3">
              <span className="d-hour text-5xl md:text-6xl">{t("time")}</span>
              <span className="text-sm">{t("label")}</span>
            </p>
            <h1 className="d-display d-rise d-rise-2 mt-3 max-w-[11ch] text-[clamp(3.5rem,11vw,9rem)]" id="dawn-title">
              {t("title")}
            </h1>
            <p className="d-rise d-rise-3 mt-5 max-w-xl text-lg leading-8 text-white/90">{t("lead")}</p>
          </div>
          <form action={searchAction} className="d-rise d-rise-3 rounded-[20px] bg-white/95 p-2 text-[var(--d-ink)] shadow-lg" method="get" role="search">
            <label className="sr-only" htmlFor="home-search">
              {t("searchLabel")}
            </label>
            <div className="flex items-center">
              <input
                autoComplete="off"
                className="min-h-12 min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-[#5b6470]"
                enterKeyHint="search"
                id="home-search"
                name="q"
                placeholder={t("searchPlaceholder")}
                type="search"
              />
              <button className="min-h-12 rounded-[14px] bg-[var(--d-ink)] px-5 text-sm font-semibold text-white" type="submit">
                {t("searchButton")}
              </button>
            </div>
          </form>
        </div>
        <p className="absolute bottom-2 right-[var(--d-gutter)] text-[11px] text-white/70">{t("photo")}</p>
      </div>

      {places.length > 0 ? (
        <div className="py-14 md:py-20">
          <div className="flex items-end justify-between gap-6 px-[var(--d-gutter)]">
            <div>
              <h2 className="d-title text-[clamp(1.75rem,3.4vw,2.75rem)]">{t("placesTitle")}</h2>
              <p className="mt-1 text-sm text-[var(--d-ink-soft)] md:hidden">{t("placesHint")}</p>
            </div>
            <StripControls next={t("stripNext")} previous={t("stripPrevious")} target="dawn-places" />
          </div>
          <ul className="d-strip mt-8 flex gap-4 overflow-x-auto px-[var(--d-gutter)] pb-2" data-reveal id="dawn-places">
            {places.map((place) => (
              <li className="w-[72vw] shrink-0 sm:w-[44vw] lg:w-[23vw]" key={place.slug}>
                <Link className="group block" href={{ pathname: "/places/[slug]", params: { slug: place.slug } }} prefetch={false}>
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-[22px] bg-white/50">
                    {place.image ? (
                      <Image
                        alt={place.image.alt}
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                        fill
                        sizes="(min-width: 1024px) 23vw, (min-width: 640px) 44vw, 72vw"
                        src={place.image.url}
                      />
                    ) : null}
                    <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold">
                      {areaName(place.area, locale)}
                    </span>
                  </span>
                  <span className="d-title mt-3 block text-xl">{place.nameVi}</span>
                  <span className="mt-1 line-clamp-2 block text-sm leading-6 text-[var(--d-ink-soft)]">{place.excerptVi}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 px-[var(--d-gutter)]">
            <Link className="text-sm font-semibold text-[var(--d-sea)] underline underline-offset-4" href="/map">
              {t("allPlaces")}
            </Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
