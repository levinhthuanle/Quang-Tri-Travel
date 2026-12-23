"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import { useRef } from "react";
import { Link } from "@/i18n/navigation";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export type RouteStop = {
  slug: string;
  name: string;
  area: string;
  excerpt: string;
  km: number;
  x: number;
  y: number;
  image: { url: string; alt: string } | null;
};

type Labels = { km: string; open: string; map: string; mapLabel: string; hint: string };

const ZOOM = 2.2;

/**
 * "Nơi bạn sẽ đi qua" as a flight along a real route. Desktop with motion: the section is pinned and scrolling flies a
 * camera over the province outline from stop to stop, drawing the route and showing each place beside the map.
 * Phones, tablets, reduced motion and no JavaScript: the whole route on a still map, with the stops as a swipeable row.
 */
export function PlaceRoute({
  stops,
  outline,
  width,
  height,
  labels
}: {
  stops: RouteStop[];
  outline: string;
  width: number;
  height: number;
  labels: Labels;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const routePoints = stops.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`).join(" ");

  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        root.classList.add("route-live");
        const camera = root.querySelector<SVGGElement>("[data-camera]");
        const route = root.querySelector<SVGPolylineElement>("[data-route]");
        const markers = Array.from(root.querySelectorAll<SVGGElement>("[data-marker]"));
        const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-stop-card]"));
        const counter = root.querySelector<HTMLElement>("[data-counter]");
        if (!camera || !route) return;

        // Route length per stop, so the line is drawn exactly up to the stop being shown.
        const lengths = [0];
        for (let i = 1; i < stops.length; i++) {
          lengths.push(lengths[i - 1] + Math.hypot(stops[i].x - stops[i - 1].x, stops[i].y - stops[i - 1].y));
        }
        const total = lengths[lengths.length - 1] || 1;
        route.style.strokeDasharray = `${total}`;
        route.style.strokeDashoffset = `${total}`;

        const view = { x: width / 2, y: height / 2, s: 1, drawn: 0 };
        const render = () => {
          camera.setAttribute(
            "transform",
            `translate(${width / 2} ${height / 2}) scale(${view.s}) translate(${-view.x} ${-view.y})`
          );
          route.style.strokeDashoffset = `${total - view.drawn}`;
          // Dash lengths are in map units, so the width is scaled by hand instead of non-scaling-stroke.
          route.setAttribute("stroke-width", String(3 / view.s));
          // Keep markers and labels the same size on screen whatever the zoom.
          for (const marker of markers)
            marker.setAttribute("transform", `translate(${marker.dataset.x} ${marker.dataset.y}) scale(${1 / view.s})`);
          // Names only once zoomed in: at full view the coastal stops sit a few pixels apart.
          root.style.setProperty("--route-labels", view.s > 1.8 ? "1" : "0");
        };
        render();
        gsap.set(cards, { autoAlpha: 0, y: 24 });

        const tl = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          onUpdate: render,
          scrollTrigger: {
            trigger: root.querySelector("[data-route-pin]"),
            pin: true,
            scrub: 0.6,
            start: "top top",
            end: () => `+=${stops.length * window.innerHeight * 0.65}`,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const index = Math.min(stops.length - 1, Math.floor(self.progress * stops.length));
              if (counter)
                counter.textContent = `${String(index + 1).padStart(2, "0")} / ${String(stops.length).padStart(2, "0")}`;
            }
          }
        });
        stops.forEach((stop, i) => {
          tl.to(view, { x: stop.x, y: stop.y, s: ZOOM, drawn: lengths[i], duration: 1 }, i * 1.5);
          tl.to(cards[i], { autoAlpha: 1, y: 0, duration: 0.4 }, i * 1.5 + 0.6);
          if (i < stops.length - 1) tl.to(cards[i], { autoAlpha: 0, y: -24, duration: 0.4 }, i * 1.5 + 1.3);
        });
        // Last beat: pull back to see the whole route.
        tl.to(view, { x: width / 2, y: height / 2, s: 1, drawn: total, duration: 1 }, stops.length * 1.5);

        return () => root.classList.remove("route-live");
      });
      return () => mm.revert();
    },
    { scope }
  );

  return (
    <div className="day-route" ref={scope}>
      <div
        className="relative grid items-center gap-8 lg:h-[100svh] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:pt-16"
        data-route-pin
      >
        <div
          className="relative mx-auto aspect-[var(--route-aspect)] w-full max-w-[min(100%,calc((100svh-6rem)*var(--route-ratio)))]"
          style={{
            ["--route-aspect" as string]: `${width}/${height}`,
            ["--route-ratio" as string]: `${width / height}`
          }}
        >
          <svg
            aria-label={labels.mapLabel}
            className="h-full w-full overflow-hidden"
            role="img"
            viewBox={`0 0 ${width} ${height}`}
          >
            <rect fill="#cfe0e3" height={height} width={width} />
            <g data-camera>
              <polygon
                fill="#efe6d6"
                points={outline}
                stroke="#10131a"
                strokeOpacity="0.35"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                data-route
                fill="none"
                points={routePoints}
                stroke="#e4572e"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
              />
              {stops.map((stop, i) => (
                <g
                  data-marker
                  data-x={stop.x}
                  data-y={stop.y}
                  key={stop.slug}
                  transform={`translate(${stop.x} ${stop.y})`}
                >
                  <circle fill="#10131a" r="11" stroke="#f2ebe1" strokeWidth="3" />
                  <text dy="4" fill="#fff" fontSize="11" fontWeight="700" textAnchor="middle">
                    {i + 1}
                  </text>
                  <text
                    className="route-label"
                    dx="18"
                    dy="5"
                    fill="#10131a"
                    fontSize="14"
                    fontWeight="600"
                    paintOrder="stroke"
                    stroke="#f2ebe1"
                    strokeWidth="4"
                  >
                    {stop.name}
                  </text>
                </g>
              ))}
            </g>
          </svg>
          <p className="route-only mt-2 hidden text-xs text-[var(--d-ink-soft)] lg:block" data-counter>
            01 / {String(stops.length).padStart(2, "0")}
          </p>
        </div>

        {/* Desktop with motion: one card per stop, stacked; the timeline shows the current one. */}
        <div className="route-only relative hidden h-[min(70svh,560px)] lg:block">
          {stops.map((stop) => (
            <article className="absolute inset-0 flex flex-col justify-center" data-stop-card key={stop.slug}>
              <p className="d-hour text-5xl text-[var(--d-rose)]">{labels.km.replace("{km}", String(stop.km))}</p>
              <div className="relative mt-4 aspect-[3/2] w-full overflow-hidden rounded-lg bg-black/10">
                {stop.image ? (
                  <Image alt={stop.image.alt} className="object-cover" fill sizes="40vw" src={stop.image.url} />
                ) : null}
              </div>
              <p className="mt-4 text-sm text-[var(--d-ink-soft)]">{stop.area}</p>
              <h3 className="d-title mt-1 text-[clamp(1.75rem,2.6vw,2.5rem)]">{stop.name}</h3>
              <p className="mt-2 line-clamp-2 max-w-[48ch] text-sm leading-6 text-[var(--d-ink-soft)]">
                {stop.excerpt}
              </p>
              <Link
                className="mt-4 w-fit text-sm font-semibold text-[var(--d-sea)] underline underline-offset-4"
                href={{ pathname: "/places/[slug]", params: { slug: stop.slug } }}
                prefetch={false}
              >
                {labels.open}
              </Link>
            </article>
          ))}
        </div>
      </div>

      {/* Everyone else: the stops as a row under the still map. */}
      <div className="route-still">
        <p className="mt-4 text-sm text-[var(--d-ink-soft)] lg:hidden">{labels.hint}</p>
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
                    {labels.km.replace("{km}", String(stop.km))}, {stop.area}
                  </span>
                  <span className="d-title mt-0.5 block text-lg leading-tight">{stop.name}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
