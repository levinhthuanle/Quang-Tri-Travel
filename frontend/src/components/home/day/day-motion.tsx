"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, type ReactNode } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export const HOURS = ["dawn", "noon", "dusk", "evening", "late", "night"] as const;
export type Hour = (typeof HOURS)[number];

/**
 * The day's motion, in one place:
 * - sky: one fixed sky behind the page; each hour's sky fades in as its chapter scrolls up (scrubbed opacity only).
 * - drift: the dawn photograph sinks a little slower than the page.
 * - reveal: elements marked data-reveal rise in once.
 * Without JavaScript or with reduced motion, every chapter keeps its own static sky and nothing moves.
 */
export function DayMotion({ children }: { children: ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        root.classList.add("has-sky");
        for (const hour of HOURS) {
          const section = root.querySelector<HTMLElement>(`[data-hour="${hour}"]`);
          if (!section) continue;
          if (hour !== "dawn") {
            gsap.to(root.querySelector(`[data-sky="${hour}"]`), {
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top 90%",
                end: "top 30%",
                scrub: true
              }
            });
          }
        }

        gsap.to(root.querySelectorAll("[data-drift]"), {
          yPercent: 10,
          ease: "none",
          scrollTrigger: {
            trigger: root.querySelector('[data-hour="dawn"]'),
            start: "top top",
            end: "bottom top",
            scrub: true
          }
        });

        for (const group of root.querySelectorAll<HTMLElement>("[data-reveal]")) {
          gsap.from(group.children, {
            y: 28,
            autoAlpha: 0,
            duration: 0.9,
            ease: "power3.out",
            stagger: 0.07,
            scrollTrigger: { trigger: group, start: "top 85%", once: true }
          });
        }

        return () => root.classList.remove("has-sky");
      });
      return () => mm.revert();
    },
    { scope }
  );

  return (
    <div className="day relative isolate min-h-screen" ref={scope}>
      <div aria-hidden="true" className="day-sky">
        <div className="day-dawn" data-sky="dawn" />
        <div className="day-noon" data-sky="noon" />
        <div className="day-dusk" data-sky="dusk" />
        <div className="day-evening" data-sky="evening" />
        <div className="day-late" data-sky="late" />
        <div className="day-night" data-sky="night" />
      </div>
      {children}
    </div>
  );
}
