"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type AtlasArea = {
  slug: string;
  name: string;
  summary: string;
  placesLabel: string;
  exploreLabel: string;
  x: number;
  y: number;
  themes: readonly string[];
  image: { src: string; alt: string };
};

/**
 * Where each region's label sits relative to its marker. Neighbouring regions on the coast and in the west are a few
 * km apart, so a single left/right rule makes labels collide (Đông Hà / Hải Lăng / Mỹ Thủy, Khe Sanh / Lao Bảo).
 */
const LABEL_SIDE: Record<string, "left" | "right" | "below" | "aboveLeft"> = {
  "dong-ha-thanh-co": "left",
  "hai-lang": "left",
  "my-thuy": "aboveLeft", // on the coast edge: room only above and to the left
  "cua-viet-gio-linh": "left",
  "cua-tung-vinh-linh": "left",
  "khe-sanh-dakrong": "right",
  "lao-bao": "below"
};
const LABEL_SIDE_CLASS = {
  left: "right-full top-1/2 -translate-y-1/2",
  right: "left-full top-1/2 -translate-y-1/2",
  below: "left-1/2 top-full -translate-x-1/2",
  aboveLeft: "bottom-full right-0"
};
const labelSide = (area: { slug: string; x: number }) => LABEL_SIDE[area.slug] ?? (area.x > 0.6 ? "left" : "right");

type Labels = { filters: string; all: string; map: string; themes: Record<string, string> };

/**
 * The atlas: a lacquer map of the province (outline drawn from real coordinates, not to scale) with the
 * regions as real buttons placed over it. Theme filters dim the regions that do not match; choosing a region opens
 * its preview beside the map. No map tiles or Leaflet on the homepage.
 */
export function AtlasExplorer({
  areas,
  outline,
  aspect,
  themes,
  labels
}: {
  areas: AtlasArea[];
  outline: string;
  aspect: number;
  themes: readonly string[];
  labels: Labels;
}) {
  const [theme, setTheme] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(areas[0]?.slug ?? null);
  const matches = useMemo(
    () => new Set(areas.filter((area) => !theme || area.themes.includes(theme)).map((area) => area.slug)),
    [areas, theme]
  );
  const current = areas.find((area) => area.slug === selected) ?? null;

  function chooseTheme(next: string | null) {
    setTheme(next);
    if (selected && next && !areas.find((area) => area.slug === selected)?.themes.includes(next)) {
      setSelected(areas.find((area) => area.themes.includes(next))?.slug ?? null);
    }
  }

  return (
    <div className="grid grid-cols-12 gap-x-6 gap-y-10">
      <div aria-label={labels.filters} className="col-span-12 flex flex-wrap gap-2" role="group">
        {[null, ...themes].map((item) => (
          <button
            aria-pressed={theme === item}
            className={cn(
              "min-h-11 border px-4 text-sm transition-colors",
              theme === item
                ? "border-[var(--sm-sand)] bg-[var(--sm-sand)] text-[var(--sm-ink)]"
                : "border-[var(--sm-seam)] text-[var(--sm-ivory)] hover:border-[var(--sm-sand)]"
            )}
            key={item ?? "all"}
            onClick={() => chooseTheme(item)}
            type="button"
          >
            {item ? labels.themes[item] : labels.all}
          </button>
        ))}
      </div>

      <div className="col-span-12 flex justify-center md:col-span-6">
        {/* Sized by height: the province is tall and narrow, so the viewport height is the real constraint. */}
        <div className="relative h-[min(74svh,720px)] max-w-full" style={{ aspectRatio: aspect }}>
          <svg aria-hidden="true" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 1000 1000">
            <polygon fill="var(--sm-green-2)" points={outline} stroke="var(--sm-sand)" strokeLinejoin="round" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <ul aria-label={labels.map}>
            {areas.map((area) => {
              const active = area.slug === selected;
              const visible = matches.has(area.slug);
              return (
                <li className="absolute" key={area.slug} style={{ left: `${area.x * 100}%`, top: `${area.y * 100}%` }}>
                  <button
                    aria-pressed={active}
                    className={cn(
                      "group relative -translate-x-1/2 -translate-y-1/2 p-3 transition-opacity duration-500",
                      visible ? "opacity-100" : "opacity-25"
                    )}
                    onClick={() => setSelected(area.slug)}
                    type="button"
                  >
                    <span
                      className={cn(
                        "block rotate-45 border transition-all duration-500",
                        active
                          ? "size-4 border-[var(--sm-ivory)] bg-[var(--sm-cinnabar)]"
                          : "size-3 border-[var(--sm-sand)] bg-[var(--sm-ink)] group-hover:bg-[var(--sm-sand)]"
                      )}
                    />
                    <span
                      className={cn(
                        "absolute whitespace-nowrap text-xs transition-colors",
                        LABEL_SIDE_CLASS[labelSide(area)],
                        active ? "text-[var(--sm-ivory)]" : "text-[var(--sm-ivory-2)]"
                      )}
                    >
                      {area.name}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div aria-live="polite" className="col-span-12 md:col-span-5 md:col-start-8 md:self-center">
        {current ? (
          <article key={current.slug}>
            <div className="relative aspect-[3/2] overflow-hidden">
              <Image alt={current.image.alt} className="object-cover" fill quality={55} sizes="(min-width: 768px) 40vw, 100vw" src={current.image.src} />
            </div>
            <h3 className="sm-title mt-6 text-[clamp(1.75rem,2.8vw,2.5rem)]">{current.name}</h3>
            <p className="mt-2 text-sm text-[var(--sm-sand)]">
              {current.themes.map((item) => labels.themes[item]).join(", ")}
            </p>
            <p className="mt-4 max-w-[48ch] text-base leading-7 text-[var(--sm-ivory-2)]">{current.summary}</p>
            <p className="mt-6 flex flex-wrap items-baseline justify-between gap-4 border-t border-[var(--sm-seam)] pt-4 text-sm">
              <span>{current.placesLabel}</span>
              <Link
                className="sm-link text-[var(--sm-sand)]"
                href={{ pathname: "/restaurants", query: { area: current.slug } }}
                prefetch={false}
              >
                {current.exploreLabel}
              </Link>
            </p>
          </article>
        ) : null}
      </div>
    </div>
  );
}
