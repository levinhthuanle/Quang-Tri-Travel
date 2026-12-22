import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import type { AppLocale } from "@/i18n/routing";
import { EDITORIAL_PHOTOS, photoCredit } from "@/modules/home";
import { CHAPTERS } from "./home-nav";
import { Motion } from "./motion";

/** The closing frame: the river line at dusk, the slogan at full scale, the index once more, and every credit. */
export async function Colophon({
  showDemoNote,
  closing
}: {
  showDemoNote: boolean;
  /** The closing photograph: the sea, where the journey across the province ends. */
  closing: { src: string; credit: string | null } | null;
}) {
  const locale = (await getLocale()) as AppLocale;
  const [t, tNav, tCommon] = await Promise.all([
    getTranslations("home.colophon"),
    getTranslations("home.nav"),
    getTranslations("common")
  ]);
  const credits = Object.values(EDITORIAL_PHOTOS);

  return (
    <Motion as="footer" className="relative isolate overflow-hidden" preset="reveal">
      <div className="relative flex min-h-[90svh] flex-col justify-end px-[var(--sm-gutter)] pb-14 pt-32">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[var(--sm-ink-2)]">
          {closing ? (
            <div className="absolute inset-x-0 -top-[10%] h-[120%]" data-sm-drift>
              <Image alt="" className="object-cover" fill quality={55} sizes="100vw" src={closing.src} />
            </div>
          ) : null}
          <div className="sm-pool absolute inset-0" />
          <div className="absolute inset-0 bg-[rgb(13_26_34/0.35)]" />
        </div>
        <p className="sm-display max-w-[14ch] text-[clamp(3.5rem,10vw,10rem)]" data-sm-fade>
          {brand.slogan[locale]}
        </p>
        <nav aria-label={tNav("label")} className="mt-12">
          <ol className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {CHAPTERS.map((chapter, index) => (
              <li key={chapter.key}>
                <a className="flex items-baseline gap-1.5" href={`#${chapter.anchor}`}>
                  <span className="sm-numeral text-base">{String(index + 1).padStart(2, "0")}</span>
                  <span className="sm-link">{tNav(`chapters.${chapter.key}`)}</span>
                </a>
              </li>
            ))}
            <li>
              <a className="sm-link text-[var(--sm-sand)]" href="#hero-title">
                {t("backToTop")}
              </a>
            </li>
          </ol>
        </nav>
      </div>

      <div className="grid grid-cols-12 gap-x-6 gap-y-6 border-t border-[var(--sm-seam)] bg-[var(--sm-ink)] px-[var(--sm-gutter)] py-10">
        <div className="col-span-12 md:col-span-3">
          <p className="sm-title text-xl">{brand.name}</p>
          {showDemoNote ? <p className="sm-caption mt-3 max-w-[36ch]">{tCommon("demoDataBanner")}</p> : null}
        </div>
        <div className="col-span-12 md:col-span-9">
          <h2 className="text-sm font-semibold">{t("credits")}</h2>
          <p className="sm-caption mt-1">{t("creditsNote")}</p>
          <ul className="sm-caption mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {credits.map((photo) => (
              <li key={photo.src}>{photoCredit(photo)}</li>
            ))}
            {closing?.credit ? <li>{closing.credit}</li> : null}
          </ul>
        </div>
      </div>
    </Motion>
  );
}
