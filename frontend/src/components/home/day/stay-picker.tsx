"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { MapPin, Phone, UtensilsCrossed } from "lucide-react";
import Image from "next/image";
import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type StayView = {
  slug: string;
  name: string;
  address: string;
  area: string;
  areaName: string;
  kind: "homestay" | "resort" | "guesthouse" | "hotel";
  phone: string | null;
  dining: boolean;
  image: { url: string; alt: string } | null;
  mapsUrl: string;
};

type Labels = {
  all: string;
  filter: string;
  kinds: Record<StayView["kind"], string>;
  dining: string;
  call: string;
  callShort: string;
  noPhone: string;
  more: string;
  less: string;
  maps: string;
  mapsShort: string;
  mapsLabel: string;
};

const FIRST = 8;

const CARD =
  "flex w-[72vw] shrink-0 flex-col overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/10 sm:w-auto";

/** Places to stay, filtered by region; each card calls the host directly (tel:), the way people book here. */
export function StayPicker({
  stays,
  areas,
  labels
}: {
  stays: StayView[];
  areas: { slug: string; name: string }[];
  labels: Labels;
}) {
  const [area, setArea] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const scope = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope });
  const shown = useMemo(() => stays.filter((s) => !area || s.area === area), [stays, area]);
  // Phones swipe through everything; larger screens show a grid of 8 with "show more".
  const visible = expanded ? shown : shown.slice(0, FIRST);
  const rest = expanded ? [] : shown.slice(FIRST);

  const choose = contextSafe((next: string | null) => {
    setArea(next);
    setExpanded(false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    requestAnimationFrame(() =>
      gsap.fromTo(
        "[data-stay]",
        { y: 16, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.5,
          stagger: 0.03,
          ease: "power2.out"
        }
      )
    );
  });

  const chip = (active: boolean) =>
    cn(
      "min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors",
      active ? "bg-white text-[var(--d-ink)]" : "bg-[#353a8a] hover:bg-[#40469e]"
    );

  return (
    <div ref={scope}>
      <div
        aria-label={labels.filter}
        className="d-strip -mx-[var(--d-gutter)] flex gap-2 overflow-x-auto px-[var(--d-gutter)]"
        role="group"
      >
        <button aria-pressed={area === null} className={chip(area === null)} onClick={() => choose(null)} type="button">
          {labels.all}
        </button>
        {areas.map((item) => (
          <button
            aria-pressed={area === item.slug}
            className={chip(area === item.slug)}
            key={item.slug}
            onClick={() => choose(item.slug)}
            type="button"
          >
            {item.name}
          </button>
        ))}
      </div>

      <ul className="d-strip -mx-[var(--d-gutter)] mt-8 flex gap-4 overflow-x-auto px-[var(--d-gutter)] pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 md:grid-cols-3 lg:grid-cols-4">
        {visible.map((stay) => (
          <li className={CARD} data-stay key={stay.slug}>
            <StayCardBody labels={labels} stay={stay} />
          </li>
        ))}
        {rest.map((stay) => (
          <li className={cn(CARD, "sm:hidden")} key={stay.slug}>
            <StayCardBody labels={labels} stay={stay} />
          </li>
        ))}
      </ul>

      {shown.length > FIRST ? (
        <button
          className="mt-6 hidden min-h-11 sm:inline-flex sm:items-center rounded-full border border-white/50 px-5 text-sm font-semibold"
          onClick={() => setExpanded((value) => !value)}
          type="button"
        >
          {expanded ? labels.less : `${labels.more} (${shown.length - FIRST})`}
        </button>
      ) : null}
    </div>
  );
}

function StayCardBody({ stay, labels }: { stay: StayView; labels: Labels }) {
  const action =
    "inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors";
  return (
    <>
      <a
        aria-label={labels.mapsLabel.replace("{name}", stay.name)}
        className="group relative block aspect-square overflow-hidden bg-[#2f3380]"
        href={stay.mapsUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        {stay.image ? (
          <Image
            alt={stay.image.alt}
            className="object-cover transition-transform duration-700 group-hover:scale-105"
            fill
            sizes="(min-width: 1024px) 24vw, (min-width: 768px) 32vw, (min-width: 640px) 48vw, 75vw"
            src={stay.image.url}
          />
        ) : (
          <span
            aria-hidden="true"
            className="d-display absolute inset-0 grid place-items-center p-6 text-center text-3xl text-white/25"
          >
            {stay.name}
          </span>
        )}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#0b0d1a]/90 via-[#0b0d1a]/45 to-transparent"
        />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--d-ink)]">
          {labels.kinds[stay.kind]}
        </span>
        {stay.dining ? (
          <span
            className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-white/90 text-[var(--d-ink)]"
            title={labels.dining}
          >
            <UtensilsCrossed aria-hidden="true" size={14} />
            <span className="sr-only">{labels.dining}</span>
          </span>
        ) : null}
        <span className="absolute inset-x-0 bottom-0 p-4">
          <span className="block text-xs font-medium text-white/75">{stay.areaName}</span>
          <span className="d-title mt-1 line-clamp-2 block text-xl leading-tight text-white">{stay.name}</span>
        </span>
      </a>
      <div className="flex flex-1 flex-col gap-3 p-3">
        <p className="line-clamp-1 px-1 text-sm text-white/70" title={stay.address}>
          {stay.address}
        </p>
        <div className="mt-auto flex gap-2">
          <a
            className={cn(action, "bg-white/10 hover:bg-white/20")}
            href={stay.mapsUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            <MapPin aria-hidden="true" size={15} />
            {labels.mapsShort}
          </a>
          {stay.phone ? (
            <a
              aria-label={labels.call.replace("{phone}", stay.phone)}
              className={cn(action, "bg-white text-[var(--d-ink)] hover:bg-[#ffc93c]")}
              href={`tel:${stay.phone}`}
            >
              <Phone aria-hidden="true" size={15} />
              {labels.callShort}
            </a>
          ) : (
            <span className={cn(action, "cursor-default text-xs font-medium text-white/50")}>{labels.noPhone}</span>
          )}
        </div>
      </div>
    </>
  );
}
