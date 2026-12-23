import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { getPathname, Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { PlaceCard } from "@/lib/api/types";
import { areaName } from "@/modules/areas/shared";
import { StripControls } from "./strip-controls";

/** 06:00 · Where to go. The opening frame (LCP photo, working search) and the places you will pass. */
export async function Dawn({ places }: { places: PlaceCard[] }) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("home.dawn");
  const searchAction = getPathname({ href: "/restaurants", locale });

  return (
    <section aria-labelledby="dawn-title" className="day-dawn" data-hour="dawn" id="sang">
      <div className="relative isolate flex min-h-[92svh] flex-col overflow-hidden text-white">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-x-0 -top-[6%] h-[112%]" data-drift>
            {/* The owner's photo at full fidelity: phones get a high-quality resize, larger screens the original file
                untouched (no re-encoding). A loading screen covers the first second while it arrives. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- next/image would re-encode the original */}
            <img
              alt={t("photo")}
              className="absolute inset-0 h-full w-full object-cover"
              data-hero-image
              decoding="async"
              fetchPriority="high"
              sizes="100vw"
              src="/images/day/dawn-hero-original.jpg"
              srcSet="/images/day/dawn-hero-1280.jpg 1280w, /images/day/dawn-hero-2048.jpg 2048w, /images/day/dawn-hero-original.jpg 6127w"
            />
          </div>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(28_37_48/0.45)_0%,rgb(28_37_48/0)_30%,rgb(28_37_48/0.1)_55%,rgb(28_37_48/0.7)_100%)]" />
        </div>

        <div className="mt-auto grid gap-8 px-[var(--d-gutter)] pb-12 pt-24 md:grid-cols-[1fr_minmax(0,24rem)] md:items-end md:pb-16">
          <div>
            <p className="d-rise flex items-end gap-3">
              <span className="sr-only">{`${t("time")}, ${t("label")}`}</span>
              <span aria-hidden="true" className="d-hour text-[clamp(3rem,7vw,5.5rem)] text-[var(--d-sun)]">
                {t("time")}
              </span>
              <span aria-hidden="true" className="mb-[0.4em] text-sm font-semibold">
                {t("label")}
              </span>
            </p>
            <h1
              className="d-display d-rise d-rise-2 mt-4 max-w-[10ch] text-[clamp(3.75rem,12vw,10.5rem)]"
              id="dawn-title"
            >
              {t("title")}
            </h1>
            <p className="d-rise d-rise-3 mt-5 max-w-xl text-lg leading-8 text-white/90">{t("lead")}</p>
          </div>
          <form
            action={searchAction}
            className="d-rise d-rise-3 rounded-xl bg-white/95 p-2 text-[var(--d-ink)] shadow-lg"
            method="get"
            role="search"
          >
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
              <button
                className="min-h-12 rounded-lg bg-[var(--d-ink)] px-5 text-sm font-semibold text-white"
                type="submit"
              >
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
              <h2 className="d-title text-[clamp(2rem,4.2vw,3.5rem)]">{t("placesTitle")}</h2>
              <p className="mt-1 text-sm text-[var(--d-ink-soft)] md:hidden">{t("placesHint")}</p>
            </div>
            <StripControls next={t("stripNext")} previous={t("stripPrevious")} target="dawn-places" />
          </div>
          <ul
            className="d-strip mt-8 flex gap-4 overflow-x-auto px-[var(--d-gutter)] pb-2"
            data-reveal
            id="dawn-places"
          >
            {places.map((place) => (
              <li className="w-[46vw] shrink-0 sm:w-[30vw] lg:w-[15.5vw]" key={place.slug}>
                <Link
                  className="group relative block aspect-[3/4] overflow-hidden rounded-lg bg-black/10"
                  href={{ pathname: "/places/[slug]", params: { slug: place.slug } }}
                  prefetch={false}
                >
                  {place.image ? (
                    <Image
                      alt={place.image.alt}
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                      fill
                      sizes="(min-width: 1024px) 24vw, (min-width: 640px) 45vw, 70vw"
                      src={place.image.url}
                    />
                  ) : null}
                  <span className="absolute inset-0 bg-[linear-gradient(180deg,rgb(16_19_26/0)_45%,rgb(16_19_26/0.75)_100%)]" />
                  <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                    <span className="block text-[11px] text-white/80">{areaName(place.area, locale)}</span>
                    <span className="d-title mt-0.5 block text-lg leading-tight">{place.nameVi}</span>
                  </span>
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
