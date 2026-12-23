"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import Image from "next/image";
import { useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type Dish = {
  key: string;
  name: string;
  from: string;
  line: string;
  area: string;
  q?: string;
  places: Array<{
    slug: string;
    name: string;
    address: string;
    image: { url: string; alt: string } | null;
  }>;
};

const TINTS = ["#10131a", "#b23a1e", "#1f5b70", "#3f6b2f", "#5a3220"];

/**
 * Noon: a tray seen from above (mâm cơm). Dishes sit around it; picking one turns the tray and opens the real
 * places to eat in the area the dish comes from. On small screens the dishes are a simple list of buttons.
 */
export function NoonTable({
  dishes,
  labels
}: {
  dishes: Dish[];
  labels: { see: string; real: string; realLead: string };
}) {
  const [active, setActive] = useState(0);
  const scope = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope });
  const dish = dishes[active];

  const choose = contextSafe((index: number) => {
    setActive(index);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const turn = { duration: 1.1, ease: "power3.inOut" };
    // The tray turns so the chosen dish comes to the top; labels turn back so they stay upright.
    gsap.to("[data-tray]", { rotate: (-360 / dishes.length) * index, ...turn });
    gsap.to("[data-dish-label]", {
      rotate: (360 / dishes.length) * index,
      ...turn
    });
    gsap.fromTo(
      "[data-dish-detail] > *",
      { y: 16, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.05, ease: "power2.out" }
    );
  });

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,30rem)_1fr]" ref={scope}>
      <div className="relative mx-auto hidden aspect-square w-full max-w-[30rem] lg:block">
        <div
          aria-hidden="true"
          className="absolute inset-[14%] rounded-full bg-[#fff4d1] shadow-[inset_0_0_0_14px_rgb(16_19_26/0.08)]"
        />
        <div className="absolute inset-0" data-tray>
          {dishes.map((item, index) => {
            const angle = (index / dishes.length) * Math.PI * 2 - Math.PI / 2;
            return (
              <button
                aria-pressed={index === active}
                className={cn(
                  "absolute grid size-28 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full p-3 text-center text-sm font-semibold leading-tight text-white shadow-md transition-transform",
                  index === active ? "scale-110 ring-4 ring-white" : "hover:scale-105"
                )}
                key={item.key}
                onClick={() => choose(index)}
                style={{
                  left: `${50 + Math.cos(angle) * 38}%`,
                  top: `${50 + Math.sin(angle) * 38}%`,
                  background: TINTS[index % TINTS.length]
                }}
                type="button"
              >
                <span data-dish-label>{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap gap-2 lg:hidden" role="group">
          {dishes.map((item, index) => (
            <button
              aria-pressed={index === active}
              className={cn(
                "min-h-11 rounded-full px-4 text-sm font-semibold",
                index === active ? "bg-[var(--d-ink)] text-white" : "bg-white/70"
              )}
              key={item.key}
              onClick={() => choose(index)}
              type="button"
            >
              {item.name}
            </button>
          ))}
        </div>

        <div aria-live="polite" className="mt-6 lg:mt-0" data-dish-detail>
          <p className="text-sm font-semibold text-[var(--d-rose)]">{dish.from}</p>
          <h3 className="d-title mt-1 text-[clamp(2rem,4vw,3.25rem)]">{dish.name}</h3>
          <p className="mt-3 max-w-[46ch] text-lg leading-8 text-[var(--d-ink-soft)]">{dish.line}</p>
          {dish.places.length > 0 ? (
            <>
              <p className="mt-8 text-sm font-semibold">{labels.real}</p>
              <p className="text-xs text-[var(--d-ink-soft)]">{labels.realLead}</p>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {dish.places.map((place) => (
                  <li key={place.slug}>
                    <Link
                      className="group block"
                      href={{
                        pathname: "/restaurants/[slug]",
                        params: { slug: place.slug }
                      }}
                      prefetch={false}
                    >
                      <span className="relative block aspect-[4/3] overflow-hidden rounded-md bg-white/60">
                        {place.image ? (
                          <Image
                            alt={place.image.alt}
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                            fill
                            sizes="(min-width: 640px) 24vw, 60vw"
                            src={place.image.url}
                          />
                        ) : null}
                      </span>
                      <span className="mt-2 block text-sm font-semibold leading-5">{place.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <Link
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[var(--d-ink)] px-5 text-sm font-semibold text-white"
            href={{
              pathname: "/restaurants",
              query: dish.q ? { q: dish.q } : { area: dish.area }
            }}
          >
            {labels.see}
          </Link>
        </div>
      </div>
    </div>
  );
}
