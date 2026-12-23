"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { RouteMap, type RouteMapApi } from "./route-map";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export type RouteStop = {
  slug: string;
  name: string;
  area: string;
  excerpt: string;
  km: number;
  lat: number;
  lng: number;
  image: { url: string; alt: string } | null;
};

type Labels = { km: string; open: string; hint: string };

const LIVE_QUERY = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";
const STOP_ZOOM = 12.5;
/** Timeline units per stop: fly, then hold so a snapped stop rests on screen. */
const STEP = 1.6;
const FLY = 1;

/**
 * "Nơi bạn sẽ đi qua" as a flight along a real route on a real map. Desktop with motion: the section is pinned and
 * every scroll gesture snaps to the next stop; the map flies there, the route is drawn up to it and the place is shown
 * beside the map. Phones, tablets, reduced motion and no JavaScript: the whole route on an explorable map and the
 * stops as a swipeable row.
 */
export function PlaceRoute({ stops, labels }: { stops: RouteStop[]; labels: Labels }) {
  const scope = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [api, setApi] = useState<RouteMapApi | null>(null);
  const km = (value: number) => labels.km.replace("{km}", String(value));

  useEffect(() => {
    const query = window.matchMedia(LIVE_QUERY);
    const update = () => {
      setApi(null);
      setLive(query.matches);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useGSAP(
    () => {
      const root = scope.current;
      if (!live || !api || !root) return;
      const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-stop-card]"));
      const counter = root.querySelector<HTMLElement>("[data-counter]");
      const cam = { lat: api.overviewCenter.lat, lng: api.overviewCenter.lng, z: api.overviewZoom, p: 0 };
      let active = -1;
      const setActive = (index: number) => {
        if (index === active) return;
        active = index;
        api.setActive(index);
        if (counter)
          counter.textContent = `${String(index + 1).padStart(2, "0")} / ${String(stops.length).padStart(2, "0")}`;
      };
      api.view(cam, cam.z);
      api.draw(0);
      setActive(0);
      // Vertical centring lives in GSAP (yPercent), not in a CSS translate: GSAP would freeze a CSS -50% into pixels
      // before the photo loads, and the taller card would then hang below the screen on large displays.
      gsap.set(cards, { yPercent: -50, autoAlpha: 0, y: 20 });

      const tl = gsap.timeline({
        defaults: { ease: "power3.inOut" },
        onUpdate: () => {
          api.view(cam, cam.z);
          api.draw(cam.p);
          setActive(Math.max(0, Math.min(stops.length - 1, Math.round((tl.time() - FLY) / STEP))));
        },
        scrollTrigger: {
          trigger: root.querySelector("[data-route-pin]"),
          pin: true,
          scrub: 0.4,
          start: "top top",
          end: () => `+=${stops.length * window.innerHeight * 0.55}`,
          invalidateOnRefresh: true,
          // Every gesture settles on a stop instead of leaving the camera between two places.
          snap: { snapTo: "labelsDirectional", duration: { min: 0.25, max: 0.7 }, delay: 0.05, ease: "power2.inOut" },
          // This pin is created after the map loads, later than the triggers of the chapters below it: refresh it
          // first so their positions include the pin spacing (otherwise the sky changes while this is pinned).
          refreshPriority: 1
        }
      });
      stops.forEach((stop, i) => {
        const at = i * STEP;
        tl.to(cam, { lat: stop.lat, lng: stop.lng, z: STOP_ZOOM, p: i, duration: FLY }, at);
        tl.to(cards[i], { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" }, at + FLY - 0.3);
        tl.addLabel(`stop-${i}`, at + FLY);
        if (i < stops.length - 1)
          tl.to(cards[i], { autoAlpha: 0, y: -20, duration: 0.3, ease: "power2.in" }, at + STEP);
      });
      tl.to(
        cam,
        { lat: api.overviewCenter.lat, lng: api.overviewCenter.lng, z: api.overviewZoom, duration: FLY },
        stops.length * STEP
      );
      tl.addLabel("overview", stops.length * STEP + FLY);
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    },
    { scope, dependencies: [live, api], revertOnUpdate: true }
  );

  const mapStops = stops.map((s) => ({ lat: s.lat, lng: s.lng, name: s.name }));

  return (
    <div className="day-route" ref={scope}>
      {live ? (
        <div className="relative -mx-[var(--d-gutter)] h-[100svh] w-[calc(100%+2*var(--d-gutter))] pt-16" data-route-pin>
          <div className="grid h-full grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="relative h-full overflow-hidden">
              <RouteMap className="route-map h-full w-full" live onReady={setApi} stops={mapStops} />
              <p
                className="pointer-events-none absolute bottom-5 left-[var(--d-gutter)] z-[500] rounded-full bg-[#10131a] px-3 py-1 text-xs font-semibold text-white"
                data-counter
              >
                01 / {String(stops.length).padStart(2, "0")}
              </p>
            </div>
            <div className="relative h-full">
              {stops.map((stop) => (
                <article
                  className="invisible absolute inset-x-10 top-1/2 opacity-0"
                  data-stop-card
                  key={stop.slug}
                >
                  <p className="d-hour text-6xl text-[#e4572e]">{km(stop.km)}</p>
                  <div className="relative mt-5 aspect-[3/2] max-h-[48svh] w-full overflow-hidden rounded-lg bg-black/10">
                    {stop.image ? (
                      <Image alt={stop.image.alt} className="object-cover" fill sizes="50vw" src={stop.image.url} />
                    ) : null}
                  </div>
                  <p className="mt-4 text-sm text-[var(--d-ink-soft)]">{stop.area}</p>
                  <h3 className="d-title mt-1 text-[clamp(1.75rem,2.6vw,2.5rem)]">{stop.name}</h3>
                  <p className="mt-2 line-clamp-2 max-w-[48ch] text-sm leading-6 text-[var(--d-ink-soft)]">
                    {stop.excerpt}
                  </p>
                  <Link
                    className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#10131a] px-5 text-sm font-semibold text-white"
                    href={{ pathname: "/places/[slug]", params: { slug: stop.slug } }}
                    prefetch={false}
                  >
                    {labels.open}
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div>
          <RouteMap
            className="route-map relative z-0 aspect-[4/3] w-full overflow-hidden rounded-lg lg:aspect-[16/9]"
            live={false}
            stops={mapStops}
          />
          <p className="mt-4 text-sm text-[var(--d-ink-soft)]">{labels.hint}</p>
          <ol className="d-strip -mx-[var(--d-gutter)] mt-4 flex gap-3 overflow-x-auto px-[var(--d-gutter)] pb-2">
            {stops.map((stop, i) => (
              <li className="w-[46vw] shrink-0 sm:w-[30vw] lg:w-[15.5vw]" key={stop.slug}>
                <Link
                  className="group relative block aspect-[3/4] overflow-hidden rounded-lg bg-black/10"
                  href={{ pathname: "/places/[slug]", params: { slug: stop.slug } }}
                  prefetch={false}
                >
                  {stop.image ? (
                    <Image
                      alt={stop.image.alt}
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                      fill
                      sizes="(min-width: 1024px) 24vw, (min-width: 640px) 45vw, 70vw"
                      src={stop.image.url}
                    />
                  ) : null}
                  <span className="absolute inset-0 bg-[linear-gradient(180deg,rgb(16_19_26/0)_45%,rgb(16_19_26/0.75)_100%)]" />
                  <span className="absolute left-3 top-3 grid size-7 place-items-center rounded-full bg-[#10131a] text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                    <span className="block text-[11px] text-white/80">
                      {km(stop.km)}, {stop.area}
                    </span>
                    <span className="d-title mt-0.5 block text-lg leading-tight">{stop.name}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
