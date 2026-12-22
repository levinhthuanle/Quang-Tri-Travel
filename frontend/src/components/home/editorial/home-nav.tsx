import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/common/brand-logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { brand } from "@/config/brand";
import { Link } from "@/i18n/navigation";
import { Motion } from "./motion";

export const CHAPTERS = [
  { key: "land", anchor: "dai-dat" },
  { key: "destinations", anchor: "tam-vung" },
  { key: "history", anchor: "ky-uc" },
  { key: "culture", anchor: "con-nguoi" },
  { key: "atlas", anchor: "ban-do" },
  { key: "journey", anchor: "len-duong" }
] as const;

/**
 * Transparent editorial navigation over the hero: the brand, the chapter index (the page is read in order, so the
 * index carries the chapter numbers), and the two app destinations a visitor most often wants.
 */
export async function HomeNav({ isSignedIn, showProfile }: { isSignedIn: boolean; showProfile: boolean }) {
  const t = await getTranslations("home.nav");

  return (
    <>
      {/* One reading-progress rail for the whole journey. */}
      <Motion className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px]" preset="rail">
        <span aria-hidden="true" className="block h-full origin-left scale-x-0 bg-[var(--sm-sand)]" data-sm-rail />
      </Motion>

      <nav
        aria-label={t("label")}
        className="absolute inset-x-0 top-0 z-30 flex items-center gap-6 px-[var(--sm-gutter)] py-5"
      >
        <Link aria-label={t("home")} className="flex shrink-0 items-center gap-3" href="/">
          <BrandLogo className="size-9" priority />
          <span className="sm-title hidden text-xl sm:inline">{brand.name}</span>
        </Link>

        <ol className="ml-auto hidden items-center gap-5 xl:flex">
          {CHAPTERS.map((chapter, index) => (
            <li key={chapter.key}>
              <a className="group flex items-baseline gap-1.5 text-sm text-[var(--sm-ivory)]" href={`#${chapter.anchor}`}>
                <span className="sm-numeral text-base">{String(index + 1).padStart(2, "0")}</span>
                <span className="sm-link">{t(`chapters.${chapter.key}`)}</span>
              </a>
            </li>
          ))}
        </ol>

        <div className="ml-auto flex items-center gap-4 xl:ml-6">
          <Link className="sm-link hidden text-sm md:inline" href="/restaurants">
            {t("places")}
          </Link>
          <Link className="sm-link hidden text-sm md:inline" href="/tour-generator">
            {t("plan")}
          </Link>
          {showProfile ? (
            <Link className="sm-link hidden text-sm lg:inline" href="/profile">
              {t("profile")}
            </Link>
          ) : null}
          <LanguageSwitcher isSignedIn={isSignedIn} tone="lacquer" />
          <details className="group relative xl:hidden">
            <summary
              aria-label={t("menu")}
              className="grid size-10 cursor-pointer list-none place-items-center border border-[var(--sm-seam)] [&::-webkit-details-marker]:hidden"
            >
              <span aria-hidden="true" className="flex w-4 flex-col gap-1">
                <span className="h-px bg-[var(--sm-ivory)]" />
                <span className="h-px bg-[var(--sm-ivory)]" />
              </span>
            </summary>
            <ol className="absolute right-0 top-[calc(100%+0.75rem)] w-64 border border-[var(--sm-seam)] bg-[var(--sm-ink)] p-4">
              {CHAPTERS.map((chapter, index) => (
                <li key={chapter.key}>
                  <a className="flex items-baseline gap-3 py-2 text-base" href={`#${chapter.anchor}`}>
                    <span className="sm-numeral text-lg">{String(index + 1).padStart(2, "0")}</span>
                    {t(`chapters.${chapter.key}`)}
                  </a>
                </li>
              ))}
              <li className="mt-3 border-t border-[var(--sm-seam)] pt-3">
                <Link className="block py-2 text-base" href="/restaurants">
                  {t("places")}
                </Link>
              </li>
              <li>
                <Link className="block py-2 text-base" href="/tour-generator">
                  {t("plan")}
                </Link>
              </li>
            </ol>
          </details>
        </div>
      </nav>
    </>
  );
}
