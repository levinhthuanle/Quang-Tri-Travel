"use client";

import { MapPin, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useDeferredValue, useMemo, useState } from "react";
import { AppImage } from "@/components/common/app-image";
import { Input, Select } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { fold } from "./fold";

export type PlaceView = {
  slug: string;
  name: string;
  subtitle: string | null;
  excerpt: string;
  areaSlug: string;
  areaName: string;
  latitude: number | null;
  longitude: number | null;
  image: { url: string; alt: string } | null;
  /** Lower-case, accent-free name + address + area, for search. */
  search: string;
};

export type PlacesLabels = {
  search: string;
  searchPlaceholder: string;
  area: string;
  allAreas: string;
  summary: string;
  emptyTitle: string;
  emptyBody: string;
  clear: string;
  showOnMap: string;
  open: string;
  mapLabel: string;
};

const PlacesMap = dynamic(() => import("./places-map").then((m) => m.PlacesMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-surface-muted" />
});

/** Filters, the map and the grid of places, kept in sync: pick on the map to jump to the card, and back. */
export function PlacesExplorer({
  places,
  areas,
  labels,
  initial
}: {
  places: PlaceView[];
  areas: Array<{ slug: string; name: string; count: number }>;
  labels: PlacesLabels;
  initial: { area: string; q: string };
}) {
  const [area, setArea] = useState(initial.area);
  const [q, setQ] = useState(initial.q);
  const [selected, setSelected] = useState<string | null>(null);
  const query = useDeferredValue(q);

  const filtered = useMemo(() => {
    const needle = fold(query.trim());
    return places.filter((p) => (!area || p.areaSlug === area) && (!needle || p.search.includes(needle)));
  }, [places, area, query]);

  const groups = useMemo(
    () =>
      areas
        .map((a) => ({ ...a, places: filtered.filter((p) => p.areaSlug === a.slug) }))
        .filter((g) => g.places.length > 0),
    [areas, filtered]
  );

  function pickOnMap(slug: string) {
    setSelected(slug);
    document.getElementById(`place-${slug}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function showOnMap(slug: string) {
    setSelected(slug);
    document.getElementById("places-map")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <>
      <form
        className="grid gap-3 rounded-[28px] bg-surface-elevated/[0.65] p-4 shadow-panel md:grid-cols-[2fr_1fr]"
        onSubmit={(e) => e.preventDefault()}
        role="search"
      >
        <label>
          <span className="text-xs font-bold uppercase text-content-subtle">{labels.search}</span>
          <div className="mt-2 flex items-center gap-2 rounded-app border border-line bg-surface-elevated px-3">
            <Search className="text-content-subtle" size={17} />
            <Input
              className="min-w-0 flex-1 border-0 bg-transparent px-0 py-3 text-sm shadow-none focus:border-transparent focus:ring-0"
              name="q"
              onChange={(e) => setQ(e.target.value)}
              placeholder={labels.searchPlaceholder}
              type="search"
              value={q}
            />
          </div>
        </label>
        <label>
          <span className="text-xs font-bold uppercase text-content-subtle">{labels.area}</span>
          <Select className="mt-2" name="area" onChange={(e) => setArea(e.target.value)} value={area}>
            <option value="">{labels.allAreas}</option>
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>
                {`${a.name} (${a.count})`}
              </option>
            ))}
          </Select>
        </label>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[24px] bg-surface-elevated/[0.65] px-4 py-3 text-sm font-semibold text-content-muted shadow-panel">
        <p aria-live="polite">{labels.summary.replace("{count}", String(filtered.length))}</p>
        {area || q ? (
          <button
            className="font-bold text-brand-strong underline-offset-4 hover:underline"
            onClick={() => {
              setArea("");
              setQ("");
            }}
            type="button"
          >
            {labels.clear}
          </button>
        ) : null}
      </div>

      <div
        className="relative z-0 h-[420px] overflow-hidden rounded-[28px] bg-surface-elevated/[0.65] shadow-panel md:h-[520px]"
        id="places-map"
      >
        <PlacesMap
          labels={{ open: labels.open, label: labels.mapLabel }}
          onSelect={pickOnMap}
          places={filtered}
          selected={selected}
        />
      </div>

      {groups.length === 0 ? (
        <div className="rounded-[28px] bg-surface-elevated/[0.65] p-8 text-center shadow-panel">
          <h2 className="text-section-title text-content">{labels.emptyTitle}</h2>
          <p className="mt-2 text-sm text-content-muted">{labels.emptyBody}</p>
        </div>
      ) : (
        groups.map((group) => (
          <section aria-labelledby={`area-${group.slug}`} className="flex flex-col gap-4" key={group.slug}>
            <h2 className="flex items-baseline gap-3 px-1 text-section-title text-content" id={`area-${group.slug}`}>
              {group.name}
              <span className="text-sm font-semibold text-content-subtle">{group.places.length}</span>
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {group.places.map((place) => (
                <li key={place.slug}>
                  <PlaceCard
                    isSelected={place.slug === selected}
                    labels={labels}
                    onShowOnMap={showOnMap}
                    place={place}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

function PlaceCard({
  place,
  isSelected,
  onShowOnMap,
  labels
}: {
  place: PlaceView;
  isSelected: boolean;
  onShowOnMap: (slug: string) => void;
  labels: PlacesLabels;
}) {
  const href = { pathname: "/places/[slug]" as const, params: { slug: place.slug } };
  return (
    <article
      className={`group flex h-full scroll-mt-24 flex-col overflow-hidden rounded-[28px] border bg-surface-elevated/[0.65] shadow-panel transition duration-fast ease-app hover:shadow-lift motion-safe:hover:-translate-y-0.5 ${
        isSelected ? "border-brand-strong ring-2 ring-brand-strong" : "border-line"
      }`}
      id={`place-${place.slug}`}
    >
      <Link className="block" href={href} tabIndex={-1}>
        {place.image ? (
          <AppImage
            alt={place.image.alt}
            className="aspect-[4/3]"
            sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 100vw"
            src={place.image.url}
          />
        ) : (
          <div
            aria-hidden="true"
            className="grid aspect-[4/3] place-items-center bg-surface-muted p-6 text-center text-xl font-bold text-content-subtle"
          >
            {place.name}
          </div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="flex items-center gap-1 text-sm text-content-muted">
          <MapPin aria-hidden="true" size={15} />
          {place.areaName}
        </p>
        <h3 className="mt-1 text-card-title text-content">
          <Link className="transition group-hover:text-brand-strong" href={href}>
            {place.name}
          </Link>
        </h3>
        {place.subtitle ? <p className="mt-1 text-sm font-semibold text-content-muted">{place.subtitle}</p> : null}
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-content-muted">{place.excerpt}</p>
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <Link
            className="rounded-app bg-surface-inverse px-4 py-2 text-sm font-bold text-content-inverse shadow-sm"
            href={href}
          >
            {labels.open}
          </Link>
          {place.latitude != null ? (
            <button
              className="rounded-app border border-line bg-surface-elevated px-4 py-2 text-sm font-bold text-brand-strong shadow-sm"
              onClick={() => onShowOnMap(place.slug)}
              type="button"
            >
              {labels.showOnMap}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
