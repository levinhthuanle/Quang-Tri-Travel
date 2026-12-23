import { getLocale, getTranslations } from "next-intl/server";
import { getPathname, Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { PlaceCard } from "@/lib/api/types";
import { PROVINCE_OUTLINE, ROUTE_BOUNDS } from "@/modules/home";
import { haversineDistanceKm } from "@/modules/routing/shared";
import { areaName } from "@/modules/areas/shared";
import { PlaceRoute, type RouteStop } from "./place-route";

/** 06:00 · Where to go. The opening frame (LCP photo, working search) and the places you will pass. */
export async function Dawn({ places }: { places: PlaceCard[] }) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("home.dawn");
  const route = projectRoute();
  const stops = buildStops(places, route.project, (area) => areaName(area, locale));
  const searchAction = getPathname({ href: "/restaurants", locale });

  return (
    <section aria-labelledby="dawn-title" className="day-dawn" data-hour="dawn" id="sang">
      <div className="relative isolate flex min-h-[92svh] flex-col overflow-hidden text-white">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-x-0 -top-[6%] h-[112%]" data-drift>
            {/* The owner's photo at full fidelity: phones get a high-quality resize, larger screens the original file
                untouched (no re-encoding). A loading screen covers the first second while it arrives. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- next/image would re-encode the original */}
            <img
              alt={t("photo")}
              className="absolute inset-0 h-full w-full object-cover"
              data-hero-image
              decoding="async"
              fetchPriority="high"
              sizes="100vw"
              src="/images/day/dawn-hero-original.jpg"
              srcSet="/images/day/dawn-hero-1280.jpg 1280w, /images/day/dawn-hero-2048.jpg 2048w, /images/day/dawn-hero-original.jpg 6127w"
            />
          </div>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(28_37_48/0.45)_0%,rgb(28_37_48/0)_30%,rgb(28_37_48/0.1)_55%,rgb(28_37_48/0.7)_100%)]" />
        </div>

        <div className="mt-auto grid gap-8 px-[var(--d-gutter)] pb-12 pt-24 md:grid-cols-[1fr_minmax(0,24rem)] md:items-end md:pb-16">
          <div>
            <p className="d-rise flex items-end gap-3">
              <span className="sr-only">{`${t("time")}, ${t("label")}`}</span>
              <span aria-hidden="true" className="d-hour text-[clamp(3rem,7vw,5.5rem)] text-[var(--d-sun)]">
                {t("time")}
              </span>
              <span aria-hidden="true" className="mb-[0.4em] text-sm font-semibold">
                {t("label")}
              </span>
            </p>
            <h1
              className="d-display d-rise d-rise-2 mt-4 max-w-[10ch] text-[clamp(3.75rem,12vw,10.5rem)]"
              id="dawn-title"
            >
              {t("title")}
            </h1>
            <p className="d-rise d-rise-3 mt-5 max-w-xl text-lg leading-8 text-white/90">{t("lead")}</p>
          </div>
          <form
            action={searchAction}
            className="d-rise d-rise-3 rounded-xl bg-white/95 p-2 text-[var(--d-ink)] shadow-lg"
            method="get"
            role="search"
          >
            <label className="sr-only" htmlFor="home-search">
              {t("searchLabel")}
            </label>
            <div className="flex items-center">
              <input
                autoComplete="off"
                className="min-h-12 min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-[#5b6470]"
                enterKeyHint="search"
                id="home-search"
                name="q"
                placeholder={t("searchPlaceholder")}
                type="search"
              />
              <button
                className="min-h-12 rounded-lg bg-[var(--d-ink)] px-5 text-sm font-semibold text-white"
                type="submit"
              >
                {t("searchButton")}
              </button>
            </div>
          </form>
        </div>
        <p className="absolute bottom-2 right-[var(--d-gutter)] text-[11px] text-white/70">{t("photo")}</p>
      </div>

      {stops.length > 1 ? (
        <div className="px-[var(--d-gutter)] py-14 md:py-20">
          <h2 className="d-title text-[clamp(2rem,4.2vw,3.5rem)]">{t("placesTitle")}</h2>
          <p className="mt-2 max-w-[52ch] text-base leading-7 text-[var(--d-ink-soft)]">
            {t("routeLead", { km: stops[stops.length - 1].km })}
          </p>
          <div className="mt-6">
            <PlaceRoute
              height={route.height}
              labels={{
                km: t("routeKm", { km: "{km}" }),
                open: t("routeOpen"),
                map: t("allPlaces"),
                mapLabel: t("routeMapLabel"),
                hint: t("placesHint")
              }}
              outline={route.outline}
              stops={stops}
              width={route.width}
            />
          </div>
          <Link
            className="mt-6 inline-block text-sm font-semibold text-[var(--d-sea)] underline underline-offset-4"
            href="/map"
          >
            {t("allPlaces")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

/** Equirectangular projection of the route frame into an SVG box 1000 units wide. */
function projectRoute() {
  const { minLat, maxLat, minLng, maxLng } = ROUTE_BOUNDS;
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const width = 1000;
  const scale = width / ((maxLng - minLng) * k);
  const height = Math.round((maxLat - minLat) * scale);
  const project = (lat: number, lng: number) => ({ x: (lng - minLng) * k * scale, y: (maxLat - lat) * scale });
  const outline = PROVINCE_OUTLINE.map(([lat, lng]) => {
    const { x, y } = project(lat, lng);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return { width, height, project, outline };
}

/** Stops with straight-line distance travelled so far (km, rounded). Places without coordinates are skipped. */
function buildStops(
  places: PlaceCard[],
  project: (lat: number, lng: number) => { x: number; y: number },
  area: (a: PlaceCard["area"]) => string
): RouteStop[] {
  const located = places.filter(
    (p): p is PlaceCard & { latitude: number; longitude: number } => p.latitude != null && p.longitude != null
  );
  return located
    .reduce<RouteStop[]>((stops, place, i) => {
      const previous = located[i - 1];
      const km = (stops[i - 1]?.km ?? 0) + (previous ? haversineDistanceKm(previous, place) : 0);
      const { x, y } = project(place.latitude, place.longitude);
      stops.push({
        slug: place.slug,
        name: place.nameVi,
        area: area(place.area),
        excerpt: place.excerptVi,
        km,
        x,
        y,
        image: place.image
      });
      return stops;
    }, [])
    .map((stop) => ({ ...stop, km: Math.round(stop.km) }));
}
