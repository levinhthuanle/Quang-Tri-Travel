import { getTranslations } from "next-intl/server";
import type { HomeAreaCardView } from "@/modules/home";
import { EDITORIAL_PHOTOS, photoCredit } from "@/modules/home";
import { Motion } from "./motion";
import { ChapterHead, Plate } from "./parts";

/** 01 · The land: one narrow strip from the Trường Sơn to the sea, told in two asymmetric plates. */
export async function Land({ caveArea }: { caveArea: HomeAreaCardView | undefined }) {
  const [t, tCommon] = await Promise.all([getTranslations("home.land"), getTranslations("common")]);
  const river = EDITORIAL_PHOTOS.benHai;

  return (
    <Motion
      as="section"
      className="relative px-[var(--sm-gutter)] pb-[clamp(6rem,14vw,12rem)] pt-[clamp(6rem,12vw,10rem)]"
      id="dai-dat"
      labelledBy="dai-dat-title"
      preset="reveal"
    >
      <ChapterHead chapter="land" title={t("title")} />

      <div className="mt-16 grid grid-cols-12 gap-x-6 gap-y-14 md:mt-24">
        <div className="col-span-12 md:col-span-5 md:col-start-3 md:pt-16">
          <p className="sm-lead text-[clamp(1.375rem,2.4vw,2rem)]" data-sm-fade>
            {t("lead")}
          </p>
          <p className="mt-8 max-w-[56ch] text-base leading-8 text-[var(--sm-ivory-2)]" data-sm-fade>
            {t("body")}
          </p>
        </div>

        <Plate
          alt={t("riverCaption")}
          caption={t("riverCaption")}
          className="col-span-12 md:col-span-5 md:col-start-8"
          credit={tCommon("photoCredit", { credit: photoCredit(river) })}
          frameClassName="aspect-[4/5]"
          sizes="(min-width: 768px) 40vw, 100vw"
          src={river.src}
        />

        {caveArea ? (
          <Plate
            alt={caveArea.image.alt}
            caption={t("caveCaption")}
            className="col-span-10 col-start-2 md:col-span-6 md:col-start-1 md:-mt-40"
            credit={caveArea.image.credit ? tCommon("photoCredit", { credit: caveArea.image.credit }) : null}
            drift
            frameClassName="aspect-[3/2]"
            sizes="(min-width: 768px) 48vw, 84vw"
            src={caveArea.image.src}
          />
        ) : null}
      </div>
    </Motion>
  );
}
