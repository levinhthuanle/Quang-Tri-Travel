import Image from "next/image";
import { getTranslations } from "next-intl/server";
import type { HomeAreaCardView } from "@/modules/home";
import { CHRONICLE, EDITORIAL_PHOTOS, photoCredit } from "@/modules/home";
import { Motion } from "./motion";
import { ChapterHead, Plate } from "./parts";

type Frame = { key: (typeof CHRONICLE)[number]["key"]; year: string; src: string; credit: string | null };

/**
 * 03 · Memory. A documentary frame stays still on the left while the reader moves through three dates; the frame
 * changes with the chapter being read (GSAP, desktop). On phones each chapter carries its own photograph.
 * Told plainly and with restraint: no dramatised effects on this chapter beyond the change of frame.
 */
export async function Chronicle({ areas }: { areas: HomeAreaCardView[] }) {
  const [t, tCommon] = await Promise.all([getTranslations("home.history"), getTranslations("common")]);

  const frames = CHRONICLE.flatMap((chapter): Frame[] => {
    if ("photo" in chapter) {
      const photo = EDITORIAL_PHOTOS[chapter.photo];
      return [{ key: chapter.key, year: chapter.year, src: photo.src, credit: photoCredit(photo) }];
    }
    const area = areas.find((item) => item.slug === chapter.areaPhoto);
    return area ? [{ key: chapter.key, year: chapter.year, src: area.image.src, credit: area.image.credit }] : [];
  });

  return (
    <Motion
      as="section"
      className="relative px-[var(--sm-gutter)] pb-[clamp(5rem,10vw,9rem)] pt-[clamp(6rem,12vw,10rem)]"
      id="ky-uc"
      labelledBy="ky-uc-title"
      preset="reveal"
    >
      <ChapterHead chapter="history" intro={t("intro")} title={t("title")} />

      <Motion className="mt-16 grid grid-cols-12 gap-x-6 lg:mt-24" preset="chronicle">
        <div aria-hidden="true" className="sticky top-0 col-span-7 hidden h-[100svh] items-center self-start lg:flex">
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--sm-ink-2)]">
            {frames.map((frame) => (
              <div className="absolute inset-0" data-sm-frame key={frame.key}>
                <Image alt="" className="object-cover" fill quality={60} sizes="56vw" src={frame.src} />
                <span className="sm-pool absolute inset-0" />
                <span className="sm-numeral absolute bottom-4 left-6 text-[clamp(5rem,9vw,9rem)] leading-none">
                  {frame.year}
                </span>
              </div>
            ))}
          </div>
        </div>

        <ol className="col-span-12 lg:col-span-4 lg:col-start-9">
          {frames.map((frame) => (
            <li className="flex flex-col justify-center py-14 lg:min-h-[85svh] lg:py-0" data-sm-chapter key={frame.key}>
              <Plate
                alt={t(`chapters.${frame.key}.caption`)}
                caption={t(`chapters.${frame.key}.caption`)}
                className="mb-8 lg:hidden"
                credit={frame.credit ? tCommon("photoCredit", { credit: frame.credit }) : null}
                frameClassName="aspect-[4/3]"
                sizes="100vw"
                src={frame.src}
              />
              <p className="sm-numeral text-6xl leading-none lg:hidden">{frame.year}</p>
              <h3 className="sm-title mt-4 text-[clamp(1.75rem,2.6vw,2.5rem)] lg:mt-0">{t(`chapters.${frame.key}.title`)}</h3>
              <p className="mt-5 max-w-[52ch] text-base leading-8 text-[var(--sm-ivory-2)]">{t(`chapters.${frame.key}.body`)}</p>
              <p className="sm-caption mt-6 hidden lg:block">
                {t(`chapters.${frame.key}.caption`)}
                {frame.credit ? ` ${tCommon("photoCredit", { credit: frame.credit })}` : null}
              </p>
            </li>
          ))}
        </ol>
      </Motion>

      <p className="sm-lead mx-auto mt-10 max-w-[44ch] border-t border-[var(--sm-seam)] pt-8 text-center text-xl" data-sm-fade>
        {t("respect")}
      </p>
    </Motion>
  );
}
