import type React from "react";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { getPathname, Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { HomeAreaCardView } from "@/modules/home";
import { HomeNav } from "./home-nav";
import { Motion } from "./motion";

type HeroArea = { slug: string; name: string; image: { src: string; alt: string; credit: string | null } };

/** Six lacquer shutters: the joints of a folding screen, lifted one after another when the page opens. */
const SHUTTERS = 6;

/**
 * Chapter 0, the opening frame. The photograph of the day's region paints immediately (it is the LCP element);
 * the lacquer shutters over it are lifted by GSAP. The one calm ivory panel is the working search.
 */
export async function Hero({
  hero,
  areas,
  isSignedIn,
  showProfile
}: {
  hero: HeroArea | null;
  areas: HomeAreaCardView[];
  isSignedIn: boolean;
  showProfile: boolean;
}) {
  const locale = (await getLocale()) as AppLocale;
  const [t, tCommon] = await Promise.all([getTranslations("home.hero"), getTranslations("common")]);
  const searchAction = getPathname({ href: "/restaurants", locale });

  return (
    <Motion
      as="header"
      className="sm-hero relative isolate flex min-h-[100svh] flex-col overflow-hidden"
      labelledBy="hero-title"
      preset="hero"
    >
      {hero ? (
        <div className="absolute inset-0 -z-20 overflow-hidden">
          <div className="absolute inset-x-0 -top-[8%] h-[120%]" data-sm-parallax>
            <Image alt={hero.image.alt} className="object-cover" fill priority quality={60} sizes="100vw" src={hero.image.src} />
          </div>
        </div>
      ) : null}
      <div aria-hidden="true" className="sm-pool absolute inset-0 -z-10" />
      {/* Lacquer at the top edge too, so the index stays legible over bright skies. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-40 bg-[linear-gradient(180deg,rgb(13_26_34/0.7),rgb(13_26_34/0))]" />
      <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 w-2/3 bg-[linear-gradient(90deg,rgb(13_26_34/0.55),rgb(13_26_34/0))]" />

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 grid grid-cols-3 md:grid-cols-6">
        {Array.from({ length: SHUTTERS }, (_, index) => (
          <span
            className={`border-r border-[var(--sm-seam)] bg-[var(--sm-ink)] ${index >= 3 ? "hidden md:block" : ""}`}
            data-sm-shutter
            key={index}
            style={{ "--sm-i": index } as React.CSSProperties}
          />
        ))}
      </div>

      <HomeNav isSignedIn={isSignedIn} showProfile={showProfile} />

      <div className="mt-auto grid grid-cols-12 items-end gap-x-6 gap-y-10 px-[var(--sm-gutter)] pb-32 pt-32 md:pb-24">
        <div className="col-span-12 lg:col-span-8" data-sm-lift>
          <h1 id="hero-title">
            <span className="block overflow-hidden">
              <span className="sm-title block text-[clamp(1.75rem,3.2vw,3rem)] text-[var(--sm-sand)]" data-sm-line style={{ "--sm-i": 0 } as React.CSSProperties}>
                {t("prefix")}
              </span>
            </span>
            <span className="-mt-[0.06em] block overflow-hidden pb-[0.08em]">
              <span className="sm-display -ml-[0.05em] block whitespace-nowrap text-[clamp(4.75rem,21vw,15rem)] lg:text-[clamp(8rem,15.5vw,16rem)]" data-sm-line style={{ "--sm-i": 1 } as React.CSSProperties}>
                Quảng Trị
              </span>
            </span>
          </h1>
          <p className="sm-lead mt-4 max-w-xl text-[clamp(1.25rem,2.2vw,1.75rem)] text-[var(--sm-ivory)]" data-sm-fade>
            {brand.slogan[locale]}
          </p>
        </div>

        <div className="col-span-12 bg-[var(--sm-ivory)] p-5 text-[var(--sm-ink)] sm:p-6 lg:col-span-4">
          <form action={searchAction} method="get" role="search">
            <label className="sm-title block text-2xl" htmlFor="hero-search">
              {t("searchLabel")}
            </label>
            <div className="mt-4 flex border-b border-[var(--sm-ink)]">
              <input
                autoComplete="off"
                className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#5d6266]"
                enterKeyHint="search"
                id="hero-search"
                name="q"
                placeholder={t("searchPlaceholder")}
                type="search"
              />
              <button
                className="min-h-12 shrink-0 bg-[var(--sm-ink)] px-5 text-sm font-semibold text-[var(--sm-ivory)] transition-colors hover:bg-[var(--sm-green)] focus-visible:outline-offset-2"
                type="submit"
              >
                {t("searchButton")}
              </button>
            </div>
          </form>
          {areas.length > 0 ? (
            <nav aria-labelledby="hero-areas" className="mt-5">
              <p className="text-xs text-[#4a4f52]" id="hero-areas">
                {t("areasLabel")}
              </p>
              <ul className="mt-2 grid grid-cols-1 gap-x-4 text-sm min-[400px]:grid-cols-2">
                {areas.map((area) => (
                  <li key={area.slug}>
                    <Link
                      className="block py-1.5 underline decoration-[#0d1a22]/25 underline-offset-4 transition-colors hover:decoration-current"
                      href={{ pathname: "/restaurants", query: { area: area.slug } }}
                      prefetch={false}
                    >
                      {area.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      </div>

      {/* Bottom-left: the cue into chapter 01 and the photo credit (bottom-right belongs to the music player). */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 px-[var(--sm-gutter)] pb-5 pr-40 md:flex-row md:items-end md:gap-8">
        <a className="flex items-center gap-3 text-xs text-[var(--sm-ivory-2)]" href="#dai-dat">
          <span aria-hidden="true" className="block h-8 w-px bg-[var(--sm-sand)] md:h-10" />
          <span className="sm-numeral text-2xl leading-none">01</span>
          {t("scroll")}
        </a>
        {hero ? (
          <p className="sm-caption max-w-[60ch]">
            {t("photo", { area: hero.name })}
            {hero.image.credit ? `. ${tCommon("photoCredit", { credit: hero.image.credit })}` : null}
          </p>
        ) : null}
      </div>
    </Motion>
  );
}
