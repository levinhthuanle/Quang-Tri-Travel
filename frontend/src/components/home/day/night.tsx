import { getLocale, getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { SiteFooter } from "@/components/layout/site-footer";
import type { AppLocale } from "@/i18n/routing";

/** 21:00 · The close: the slogan, the way back to the start of the day, the photo note. */
export async function Night({ showDemoNote }: { showDemoNote: boolean }) {
  const locale = (await getLocale()) as AppLocale;
  const [t, tCommon] = await Promise.all([getTranslations("home.night"), getTranslations("common")]);
  return (
    <div className="day-night px-[var(--d-gutter)] pt-20" data-hour="night">
      <p
        aria-hidden="true"
        className="d-hour text-[clamp(5.5rem,19vw,16rem)] text-white/15 before:content-[attr(data-numeral)]"
        data-numeral={t("time")}
      />
      <p className="d-display -mt-[0.35em] max-w-[13ch] text-[clamp(3rem,8vw,7.5rem)]">{brand.slogan[locale]}</p>
      <a className="mt-8 inline-block text-sm font-semibold underline underline-offset-4" href="#sang">
        {t("backToTop")}
      </a>
      {showDemoNote ? <p className="mt-6 text-xs text-white/60">{tCommon("demoDataBanner")}</p> : null}
      <p className="mt-6 text-xs leading-6 text-white/60">{t("note")}</p>
      <SiteFooter className="-mx-[var(--d-gutter)] mt-12 border-t border-white/15 pb-20" tone="dark" />
    </div>
  );
}
