"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import Image from "next/image";
import { useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type TripStop = {
  time: string;
  kind: "place" | "meal";
  name: string;
  href: {
    pathname: "/places/[slug]" | "/restaurants/[slug]";
    params: { slug: string };
  } | null;
  image: { url: string; alt: string } | null;
};
export type TripDay = { title: string; label: string; stops: TripStop[] };

/** "How many days do you have?" — 1, 2 or 3 days; day n is always the same day, longer trips add days. */
export function TripPicker({ days, labels }: { days: TripDay[]; labels: { choices: string[]; group: string } }) {
  const [count, setCount] = useState(Math.min(2, days.length));
  const scope = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope });

  const choose = contextSafe((next: number) => {
    setCount(next);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    requestAnimationFrame(() =>
      gsap.fromTo(
        "[data-trip-stop]",
        { y: 18, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          stagger: 0.04,
          ease: "power2.out"
        }
      )
    );
  });

  return (
    <div ref={scope}>
      <div aria-label={labels.group} className="inline-flex rounded-full bg-white/15 p-1" role="group">
        {labels.choices.map((label, index) => (
          <button
            aria-pressed={count === index + 1}
            className={cn(
              "min-h-11 rounded-full px-5 text-sm font-semibold transition-colors",
              count === index + 1 ? "bg-white text-[var(--d-ink)]" : "text-white"
            )}
            key={label}
            onClick={() => choose(index + 1)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      <ol
        className={cn(
          "mt-8 grid gap-5",
          count === 1 ? "md:grid-cols-1" : count === 2 ? "md:grid-cols-2" : "md:grid-cols-3"
        )}
      >
        {days.slice(0, count).map((day) => (
          <li className="rounded-lg bg-black/15 p-5" key={day.label}>
            <p className="text-xs font-semibold text-white/70">{day.label}</p>
            <h3 className="d-title mt-1 text-2xl">{day.title}</h3>
            <ul className="mt-4 space-y-3">
              {day.stops.map((stop) => {
                const body = (
                  <span className="flex items-center gap-3">
                    <span className="d-hour w-12 shrink-0 text-lg text-white/80">{stop.time}</span>
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-white/20">
                      {stop.image ? (
                        <Image alt="" className="object-cover" fill sizes="96px" src={stop.image.url} />
                      ) : null}
                    </span>
                    <span className={cn("text-sm leading-5", stop.kind === "meal" && "italic")}>{stop.name}</span>
                  </span>
                );
                return (
                  <li data-trip-stop key={`${stop.time}-${stop.name}`}>
                    {stop.href ? (
                      <Link className="block rounded-xl hover:bg-white/10" href={stop.href} prefetch={false}>
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
