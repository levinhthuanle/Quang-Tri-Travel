import { getLocale, getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

/** 21:00 · The close: the slogan, the way back to the start of the day, the photo note. */
export async function Night({ showDemoNote }: { showDemoNote: boolean }) {
  const locale = (await getLocale()) as AppLocale;
  const [t, tNav, tCommon] = await Promise.all([
    getTranslations("home.night"),
    getTranslations("home.nav"),
    getTranslations("common")
  ]);
  return (
    <footer className="day-night px-[var(--d-gutter)] pb-10 pt-20" data-hour="night">
      <p
        aria-hidden="true"
        className="d-hour text-[clamp(5.5rem,19vw,16rem)] text-white/15 before:content-[attr(data-numeral)]"
        data-numeral={t("time")}
      />
      <p className="d-display -mt-[0.35em] max-w-[13ch] text-[clamp(3rem,8vw,7.5rem)]">{brand.slogan[locale]}</p>
      <nav aria-label={tNav("label")} className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <a className="underline-offset-4 hover:underline" href="#sang">
          {tNav("dawn")}
        </a>
        <a className="underline-offset-4 hover:underline" href="#trua">
          {tNav("noon")}
        </a>
        <a className="underline-offset-4 hover:underline" href="#chieu">
          {tNav("dusk")}
        </a>
        <a className="underline-offset-4 hover:underline" href="#toi">
          {tNav("evening")}
        </a>
        <a className="underline-offset-4 hover:underline" href="#tro-ly">
          {tNav("late")}
        </a>
        <Link className="underline-offset-4 hover:underline" href="/restaurants">
          {tNav("places")}
        </Link>
        <Link className="underline-offset-4 hover:underline" href="/map">
          {tNav("map")}
        </Link>
        <a className="font-semibold underline underline-offset-4" href="#sang">
          {t("backToTop")}
        </a>
      </nav>
      <div className="mt-12 border-t border-white/15 pt-6 text-xs leading-6 text-white/60">
        <p>{brand.name}</p>
        <p>{t("note")}</p>
        {showDemoNote ? <p>{tCommon("demoDataBanner")}</p> : null}
      </div>
    </footer>
  );
}
