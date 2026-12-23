"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Phone, UtensilsCrossed } from "lucide-react";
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
};

const FIRST = 8;

/** Places to stay, filtered by region; each card calls the host directly (tel:), the way people book here. */
export function StayPicker({
  stays,
  areas,
  labels,
}: {
  stays: StayView[];
  areas: { slug: string; name: string }[];
  labels: Labels;
}) {
  const [area, setArea] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const scope = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope });
  const shown = useMemo(
    () => stays.filter((s) => !area || s.area === area),
    [stays, area],
  );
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
          ease: "power2.out",
        },
      ),
    );
  });

  const chip = (active: boolean) =>
    cn(
      "min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors",
      active ? "bg-white text-[var(--d-ink)]" : "bg-white/10 hover:bg-white/20",
    );

  return (
    <div ref={scope}>
      <div
        aria-label={labels.filter}
        className="d-strip -mx-[var(--d-gutter)] flex gap-2 overflow-x-auto px-[var(--d-gutter)]"
        role="group"
      >
        <button
          aria-pressed={area === null}
          className={chip(area === null)}
          onClick={() => choose(null)}
          type="button"
        >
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

      <ul className="d-strip -mx-[var(--d-gutter)] mt-8 flex gap-4 overflow-x-auto px-[var(--d-gutter)] pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {visible.map((stay) => (
          <li
            className="w-[78vw] shrink-0 overflow-hidden rounded-[22px] bg-white/10 sm:w-auto"
            data-stay
            key={stay.slug}
          >
            <StayCardBody labels={labels} stay={stay} />
          </li>
        ))}
        {rest.map((stay) => (
          <li
            className="w-[78vw] shrink-0 overflow-hidden rounded-[22px] bg-white/10 sm:hidden"
            key={stay.slug}
          >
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
      <div className="relative aspect-[4/3] bg-white/10">
        {stay.image ? (
          <Image
            alt={stay.image.alt}
            className="object-cover"
            fill
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 60vw, 100vw"
            src={stay.image.url}
          />
        ) : null}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--d-ink)]">
          {labels.kinds[stay.kind]}
        </span>
      </div>
      <div className="p-4">
        <p className="text-xs text-white/70">{stay.areaName}</p>
        <h3 className="d-title mt-1 text-xl leading-snug">{stay.name}</h3>
        <p className="mt-1 line-clamp-1 text-sm text-white/75">
          {stay.address}
        </p>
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
