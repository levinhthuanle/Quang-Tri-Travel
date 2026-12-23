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
  noPhone: string;
  more: string;
  less: string;
  maps: string;
  mapsLabel: string;
};

const FIRST = 10;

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

      <ul className="d-strip -mx-[var(--d-gutter)] mt-8 flex gap-4 overflow-x-auto px-[var(--d-gutter)] pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {visible.map((stay) => (
          <li className="w-[64vw] shrink-0 overflow-hidden rounded-lg bg-[#2f3380] sm:w-auto" data-stay key={stay.slug}>
            <StayCardBody labels={labels} stay={stay} />
          </li>
        ))}
        {rest.map((stay) => (
          <li className="w-[64vw] shrink-0 overflow-hidden rounded-lg bg-[#2f3380] sm:hidden" key={stay.slug}>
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
  return (
    <>
      <a
        aria-label={labels.mapsLabel.replace("{name}", stay.name)}
        className="group relative block aspect-[3/2] overflow-hidden bg-[#353a8a]"
        href={stay.mapsUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        {stay.image ? (
          <Image
            alt={stay.image.alt}
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            fill
            sizes="(min-width: 1024px) 22vw, (min-width: 640px) 36vw, 90vw"
            src={stay.image.url}
          />
        ) : null}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--d-ink)]">
          {labels.kinds[stay.kind]}
        </span>
      </a>
      <div className="p-4">
        <p className="text-xs text-white/70">{stay.areaName}</p>
        <h3 className="d-title mt-1 text-xl leading-snug">
          <a
            className="underline-offset-4 hover:underline"
            href={stay.mapsUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            {stay.name}
          </a>
        </h3>
        <p className="mt-1 line-clamp-1 text-sm text-white/75">{stay.address}</p>
        <a
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-white underline-offset-4 hover:underline"
          href={stay.mapsUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          <MapPin aria-hidden="true" size={13} />
          {labels.maps}
        </a>
        {stay.dining ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-white/80">
            <UtensilsCrossed aria-hidden="true" size={13} />
            {labels.dining}
          </p>
        ) : null}
        {stay.phone ? (
          <a
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[var(--d-ink)]"
            href={`tel:${stay.phone}`}
          >
            <Phone aria-hidden="true" size={15} />
            {labels.call.replace("{phone}", stay.phone)}
          </a>
        ) : (
          <p className="mt-4 text-sm text-white/60">{labels.noPhone}</p>
        )}
      </div>
    </>
  );
}
