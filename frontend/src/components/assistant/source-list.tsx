"use client";

import { BedDouble, ExternalLink, MapPin, UtensilsCrossed } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { catalogHref, safeExternalUrl } from "./itinerary";
import type { AssistantSource } from "./types";

const ICONS = { place: MapPin, restaurant: UtensilsCrossed, stay: BedDouble } as const;
const chip =
  "inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white ring-1 ring-white/20";
const linkChip = `${chip} transition hover:bg-white hover:text-[#151842] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc93c]`;

/** Catalog items the answer is based on: place/restaurant open their page, stays open Google Maps in a new tab. */
export function SourceList({ items }: { items: AssistantSource[] }) {
  const t = useTranslations("tours.assistant");
  if (items.length === 0) return null;

  return (
    <div className="mt-2 max-w-full md:max-w-[80%]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{t("sources")}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item) => {
          const Icon = ICONS[item.kind] ?? MapPin;
          const content = (
            <>
              <Icon aria-hidden="true" className="size-3.5 shrink-0 text-[#ffc93c]" />
              <span className="sr-only">{t(`kind.${item.kind}`)}: </span>
              <span className="truncate font-semibold">{item.title}</span>
              {item.areaName ? <span className="shrink-0 opacity-70">· {item.areaName}</span> : null}
            </>
          );
          const href = catalogHref(item);
          const mapsUrl = safeExternalUrl(item.mapsUrl);
          return (
            <li className="max-w-full" key={`${item.kind}:${item.slug}`}>
              {href ? (
                <Link className={linkChip} href={href}>
                  {content}
                </Link>
              ) : mapsUrl ? (
                <a className={linkChip} href={mapsUrl} rel="noopener noreferrer" target="_blank" title={t("openMaps")}>
                  {content}
                  <ExternalLink aria-hidden="true" className="size-3 shrink-0 opacity-70" />
                  <span className="sr-only">({t("openMaps")})</span>
                </a>
              ) : (
                <span className={chip}>{content}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
