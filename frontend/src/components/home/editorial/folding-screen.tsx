import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { HomeAreaCardView } from "@/modules/home";
import { Motion } from "./motion";
import { ChapterHead } from "./parts";

/**
 * 02 · The eight regions as one lacquer folding screen. Desktop: the screen is pinned and vertical scroll opens it
 * sideways (GSAP, containerAnimation parallax inside each panel). Phones, tablets and reduced motion: a native
 * horizontal track with scroll snap.
 */
export async function FoldingScreen({ areas }: { areas: HomeAreaCardView[] }) {
  const [t, tCommon] = await Promise.all([getTranslations("home.destinations"), getTranslations("common")]);
  if (areas.length === 0) return null;

  return (
    <Motion as="section" className="bg-[var(--sm-green)]" id="tam-vung" labelledBy="tam-vung-title" preset="screen">
      <div className="flex flex-col lg:h-[100svh]" data-sm-pin>
        <Motion className="px-[var(--sm-gutter)] pb-10 pt-[clamp(5rem,10vw,8rem)] lg:pb-8 lg:pt-14" preset="reveal">
          <ChapterHead chapter="destinations" intro={t("intro")} title={t("title")} />
        </Motion>

        <ol className="sm-screen-track flex min-h-0 flex-1 overflow-x-auto border-y border-[var(--sm-seam)]" data-sm-track>
          {areas.map((area, index) => (
            <li
              className="relative h-[72svh] w-[82vw] shrink-0 border-r border-[var(--sm-seam)] sm:w-[56vw] lg:h-auto lg:w-[34vw] xl:w-[28vw]"
              key={area.slug}
            >
              <Link
                className="group absolute inset-0 isolate flex flex-col justify-end overflow-hidden p-6 focus-visible:-outline-offset-4"
                href={{ pathname: "/restaurants", query: { area: area.slug } }}
                prefetch={false}
              >
                <span aria-hidden="true" className="absolute inset-y-0 -left-[8%] -right-[8%] -z-10" data-sm-panel-image>
                  <Image
                    alt=""
                    className="object-cover transition-transform duration-[1.6s] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]"
                    fill
                    quality={55}
                    sizes="(min-width: 1280px) 34vw, (min-width: 1024px) 40vw, (min-width: 640px) 64vw, 92vw"
                    src={area.image.src}
                  />
                </span>
                <span aria-hidden="true" className="sm-pool absolute inset-0 -z-10" />
                <span aria-hidden="true" className="sm-numeral absolute left-6 top-5 text-4xl">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="sm-title block text-balance text-[clamp(1.75rem,2.3vw,2.375rem)]">{area.name}</span>
                <span className="mt-3 line-clamp-3 max-w-[40ch] text-sm leading-6 text-[var(--sm-ivory-2)]">{area.summary}</span>
                <span className="mt-5 flex items-baseline justify-between gap-4 border-t border-[var(--sm-seam)] pt-3 text-sm">
                  <span>{t("places", { count: area.placeCount })}</span>
                  <span className="sm-link text-[var(--sm-sand)]">{t("explore", { area: area.name })}</span>
                </span>
                {area.image.credit ? (
                  <span className="sm-caption mt-2 block truncate opacity-70">
                    {tCommon("photoCredit", { credit: area.image.credit })}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </Motion>
  );
}
