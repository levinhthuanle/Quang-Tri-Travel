"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ChevronDown } from "lucide-react";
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
  places: Array<{ slug: string; name: string; address: string; image: { url: string; alt: string } | null }>;
};

type Labels = { see: string; real: string; realLead: string };

/**
 * Noon as a menu board: one dish per line, set huge. Hovering a line (mouse) floats a real menu photo from a place
 * that serves it next to the cursor; opening a line (click, tap, keyboard) shows those places.
 */
export function NoonMenu({ dishes, labels }: { dishes: Dish[]; labels: Labels }) {
  const [open, setOpen] = useState<string | null>(dishes[0]?.key ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const scope = useRef<HTMLDivElement>(null);
  const float = useRef<HTMLDivElement>(null);
  const move = useRef<{ x: (v: number) => void; y: (v: number) => void } | null>(null);

  useGSAP(
    () => {
      if (!float.current) return;
      move.current = {
        x: gsap.quickTo(float.current, "x", { duration: 0.45, ease: "power3.out" }),
        y: gsap.quickTo(float.current, "y", { duration: 0.45, ease: "power3.out" })
      };
    },
    { scope }
  );

  const preview = hover ? dishes.find((d) => d.key === hover)?.places.find((p) => p.image)?.image : null;

  return (
    <div
      className="relative"
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || !scope.current) return;
        const box = scope.current.getBoundingClientRect();
        move.current?.x(event.clientX - box.left + 24);
        move.current?.y(event.clientY - box.top - 120);
      }}
      ref={scope}
    >
      {/* Floating menu photo (mouse only, decorative). */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-0 top-0 z-10 hidden w-56 overflow-hidden rounded-lg shadow-2xl transition-[opacity,transform] duration-300 lg:block",
          preview ? "opacity-100" : "scale-95 opacity-0"
        )}
        ref={float}
      >
        {preview ? (
          <span className="relative block aspect-[3/4]">
            <Image alt="" className="object-cover" fill sizes="224px" src={preview.url} />
          </span>
        ) : null}
      </div>

      <ul className="border-t-2 border-[var(--d-ink)]">
        {dishes.map((dish) => {
          const isOpen = open === dish.key;
          const panelId = `dish-${dish.key}`;
          return (
            <li className="border-b-2 border-[var(--d-ink)]" key={dish.key}>
              <button
                aria-controls={panelId}
                aria-expanded={isOpen}
                className="group grid w-full grid-cols-[1fr_auto] items-baseline gap-x-6 py-5 text-left md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] md:py-6"
                onClick={() => setOpen(isOpen ? null : dish.key)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setHover(dish.key)}
                onPointerLeave={() => setHover(null)}
                type="button"
              >
                <span className="d-title text-[clamp(2.25rem,6.5vw,5.5rem)] leading-[0.95] transition-transform duration-500 group-hover:translate-x-3">
                  {dish.name}
                </span>
                <span className="hidden text-sm font-semibold md:block">{dish.from}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn("size-7 shrink-0 transition-transform duration-300", isOpen && "rotate-180")}
                />
                <span className="col-span-2 mt-1 text-sm font-semibold md:hidden">{dish.from}</span>
              </button>

              <div
                className={cn(
                  "grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
                  isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                )}
                id={panelId}
              >
                <div className="overflow-hidden">
                  <div className="grid gap-6 pb-8 md:grid-cols-[minmax(0,22rem)_1fr]">
                    <div>
                      <p className="max-w-[40ch] text-lg leading-8">{dish.line}</p>
                      <Link
                        className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[var(--d-ink)] px-5 text-sm font-semibold text-white"
                        href={{ pathname: "/restaurants", query: dish.q ? { q: dish.q } : { area: dish.area } }}
                        tabIndex={isOpen ? 0 : -1}
                      >
                        {labels.see}
                      </Link>
                    </div>
                    {dish.places.length > 0 ? (
                      <div>
                        <p className="text-sm font-semibold">{labels.real}</p>
                        <p className="text-xs text-[var(--d-ink-soft)]">{labels.realLead}</p>
                        <ul className="mt-3 grid grid-cols-3 gap-3">
                          {dish.places.map((place) => (
                            <li key={place.slug}>
                              <Link
                                className="group/place block"
                                href={{ pathname: "/restaurants/[slug]", params: { slug: place.slug } }}
                                prefetch={false}
                                tabIndex={isOpen ? 0 : -1}
                              >
                                <span className="relative block aspect-[4/3] overflow-hidden rounded-md bg-[var(--d-ink)]">
                                  {!place.image ? (
                                    <span className="d-title absolute inset-0 grid place-items-center p-3 text-center text-lg leading-tight text-[#ffc93c]">
                                      {place.name}
                                    </span>
                                  ) : null}
                                  {place.image ? (
                                    <Image
                                      alt={place.image.alt}
                                      className="object-cover transition-transform duration-500 group-hover/place:scale-105"
                                      fill
                                      sizes="(min-width: 768px) 18vw, 32vw"
                                      src={place.image.url}
                                    />
                                  ) : null}
                                </span>
                                <span className="mt-2 block text-sm font-semibold leading-5">{place.name}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
