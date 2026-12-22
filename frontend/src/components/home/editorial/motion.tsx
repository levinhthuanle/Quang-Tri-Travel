"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useRef, type ReactNode } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

/**
 * One motion grammar for the homepage ("Sơn mài"): lacquer is sanded away to reveal what lies beneath.
 * - hero:      the photograph drifts on scroll (the opening shutters and title rise are CSS, see lacquer.css).
 * - reveal:    headings rise line by line, photographs are polished out of the ground once (clip + settle).
 * - screen:    the eight regions as a folding screen, pinned and moved sideways by vertical scroll (desktop).
 * - chronicle: a sticky documentary frame whose photograph changes with the chapter being read (desktop).
 * - rail:      a single reading-progress rail for the whole journey.
 * Everything is scoped to its own element and reverted on unmount by useGSAP; gsap.matchMedia drops or simplifies
 * the motion on small screens and when the visitor prefers reduced motion. Content is visible without JavaScript.
 */
export type MotionPreset = "hero" | "reveal" | "screen" | "chronicle" | "rail";

const QUERIES = {
  motion: "(prefers-reduced-motion: no-preference)",
  reduce: "(prefers-reduced-motion: reduce)"
};
const DESKTOP_MOTION = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";

export function Motion({
  preset,
  as = "div",
  className,
  id,
  labelledBy,
  children
}: {
  preset: MotionPreset;
  as?: "div" | "section" | "header" | "footer";
  className?: string;
  id?: string;
  labelledBy?: string;
  children: ReactNode;
}) {
  const scope = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      const mm = gsap.matchMedia(scope);
      PRESETS[preset](mm, root);
      return () => mm.revert();
    },
    { scope }
  );

  const Tag = as;
  return (
    <Tag aria-labelledby={labelledBy} className={className} id={id} ref={scope as never}>
      {children}
    </Tag>
  );
}

type Preset = (mm: gsap.MatchMedia, root: HTMLElement) => void;

const all = (root: HTMLElement, selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));

const hero: Preset = (mm, root) => {
  // The opening sequence itself is CSS (lacquer.css, first paint, LCP-safe). GSAP takes over once the visitor
  // scrolls: the photograph sinks slower than the page and the title lifts away faster.
  mm.add(QUERIES.motion, () => {
    gsap.to(all(root, "[data-sm-parallax]"), {
      yPercent: 12,
      ease: "none",
      scrollTrigger: { trigger: root, start: "top top", end: "bottom top", scrub: true }
    });
    gsap.to(all(root, "[data-sm-lift]"), {
      yPercent: -18,
      ease: "none",
      scrollTrigger: { trigger: root, start: "top top", end: "bottom top", scrub: true }
    });
  });
};

const reveal: Preset = (mm, root) => {
  mm.add(QUERIES.motion, () => {
    for (const heading of all(root, "[data-sm-split]")) {
      SplitText.create(heading, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.2,
            ease: "expo.out",
            stagger: 0.08,
            scrollTrigger: { trigger: heading, start: "top 88%", once: true }
          })
      });
    }

    for (const frame of all(root, "[data-sm-mask]")) {
      const image = frame.querySelector("[data-sm-zoom]");
      gsap
        .timeline({ scrollTrigger: { trigger: frame, start: "top 85%", once: true } })
        .fromTo(
          frame,
          { clipPath: "inset(100% 0% 0% 0%)" },
          { clipPath: "inset(0% 0% 0% 0%)", duration: 1.5, ease: "power4.inOut" }
        )
        .fromTo(image, { scale: 1.18 }, { scale: 1, duration: 2.2, ease: "expo.out" }, 0);
    }

    for (const element of all(root, "[data-sm-fade]")) {
      gsap.from(element, {
        autoAlpha: 0,
        y: 18,
        duration: 1,
        ease: "power3.out",
        scrollTrigger: { trigger: element, start: "top 90%", once: true }
      });
    }

    for (const element of all(root, "[data-sm-drift]")) {
      gsap.fromTo(
        element,
        { yPercent: 8 },
        { yPercent: -8, ease: "none", scrollTrigger: { trigger: element, start: "top bottom", end: "bottom top", scrub: true } }
      );
    }
  });
};

const screen: Preset = (mm, root) => {
  // Below 1024 px (or with reduced motion) the screen stays a native, swipeable horizontal track.
  mm.add(DESKTOP_MOTION, () => {
    const pin = root.querySelector<HTMLElement>("[data-sm-pin]");
    const track = root.querySelector<HTMLElement>("[data-sm-track]");
    if (!pin || !track) return;
    root.classList.add("sm-pinned");
    track.scrollLeft = 0;
    const distance = () => Math.max(0, track.scrollWidth - document.documentElement.clientWidth);

    const travel = gsap.to(track, {
      x: () => -distance(),
      ease: "none",
      scrollTrigger: {
        trigger: pin,
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        end: () => `+=${distance()}`,
        invalidateOnRefresh: true
      }
    });

    // Inside each panel the photograph slides against the panel, like light moving across lacquer.
    for (const image of all(root, "[data-sm-panel-image]")) {
      gsap.fromTo(
        image,
        { xPercent: -6 },
        {
          xPercent: 6,
          ease: "none",
          scrollTrigger: {
            trigger: image.parentElement,
            containerAnimation: travel,
            start: "left right",
            end: "right left",
            scrub: true
          }
        }
      );
    }

    return () => root.classList.remove("sm-pinned");
  });
};

const chronicle: Preset = (mm, root) => {
  mm.add({ desktop: "(min-width: 1024px)", reduce: QUERIES.reduce }, (context) => {
    const { desktop, reduce } = context.conditions as { desktop: boolean; reduce: boolean };
    if (!desktop) return;
    const frames = all(root, "[data-sm-frame]");
    const chapters = all(root, "[data-sm-chapter]");
    const duration = reduce ? 0 : 1.1;
    let active = -1;

    const show = (index: number) => {
      if (index === active) return;
      active = index;
      frames.forEach((frame, i) => {
        if (i === index) {
          gsap.fromTo(
            frame,
            { autoAlpha: 1, clipPath: "inset(0% 0% 100% 0%)", zIndex: 2 },
            { clipPath: "inset(0% 0% 0% 0%)", duration, ease: "power4.inOut", overwrite: true }
          );
        } else {
          gsap.to(frame, { zIndex: 1, delay: duration, autoAlpha: 0, duration: 0, overwrite: true });
        }
      });
      chapters.forEach((chapter, i) =>
        gsap.to(chapter, { opacity: i === index ? 1 : 0.6, duration: reduce ? 0 : 0.6, overwrite: true })
      );
    };

    gsap.set(frames, { autoAlpha: 0 });
    show(0);
    chapters.forEach((chapter, index) =>
      ScrollTrigger.create({
        trigger: chapter,
        start: "top 62%",
        end: "bottom 62%",
        onToggle: (self) => {
          if (self.isActive) show(index);
        }
      })
    );
  });
};

const rail: Preset = (mm, root) => {
  mm.add(QUERIES, () => {
    gsap.fromTo(
      all(root, "[data-sm-rail]"),
      { scaleX: 0 },
      { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.4 } }
    );
  });
};

const PRESETS: Record<MotionPreset, Preset> = { hero, reveal, screen, chronicle, rail };
