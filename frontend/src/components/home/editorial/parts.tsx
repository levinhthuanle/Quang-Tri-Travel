import Image from "next/image";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CHAPTERS } from "./home-nav";

type ChapterKey = (typeof CHAPTERS)[number]["key"];

/** Chapter opening: its number in the journey, the chapter name, and a headline that rises line by line. */
export async function ChapterHead({
  chapter,
  title,
  intro,
  className,
  inverse = false
}: {
  chapter: ChapterKey;
  title: string;
  intro?: ReactNode;
  className?: string;
  /** Ivory ground (ink type) instead of lacquer. */
  inverse?: boolean;
}) {
  const t = await getTranslations("home.nav.chapters");
  const index = CHAPTERS.findIndex((item) => item.key === chapter);

  return (
    <div className={cn("grid grid-cols-12 gap-x-6", className)}>
      <p className={cn("sm-numeral col-span-12 text-5xl md:col-span-2", inverse && "text-[var(--sm-cinnabar)]")} data-sm-fade>
        <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        <span className="sr-only">{t(chapter)}</span>
      </p>
      <div className="col-span-12 mt-6 md:col-span-10 md:mt-0">
        <h2 className="sm-title max-w-[18ch] text-[clamp(2.5rem,6vw,5.5rem)]" data-sm-split id={`${CHAPTERS[index].anchor}-title`}>
          {title}
        </h2>
        {intro ? (
          <div className={cn("mt-6 max-w-[60ch] text-lg leading-8", inverse ? "text-[#2f3639]" : "text-[var(--sm-ivory-2)]")} data-sm-fade>
            {intro}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * A photograph polished out of the ground once it scrolls into view (clip + settle). The caption always carries
 * the credit, as the CC licences require.
 */
export function Plate({
  src,
  alt,
  caption,
  credit,
  sizes,
  className,
  frameClassName,
  drift = false,
  inverse = false
}: {
  src: string;
  alt: string;
  caption: string;
  credit?: string | null;
  sizes: string;
  className?: string;
  frameClassName: string;
  drift?: boolean;
  inverse?: boolean;
}) {
  return (
    <figure className={className} data-sm-drift={drift ? "" : undefined}>
      <div className={cn("sm-mask relative", frameClassName)} data-sm-mask>
        <div className="absolute inset-0" data-sm-zoom>
          <Image alt={alt} className="object-cover" fill quality={60} sizes={sizes} src={src} />
        </div>
      </div>
      <figcaption className={cn("sm-caption mt-3 max-w-[48ch]", inverse && "sm-on-ivory")}>
        {caption}
        {credit ? <span className="block opacity-80">{credit}</span> : null}
      </figcaption>
    </figure>
  );
}
