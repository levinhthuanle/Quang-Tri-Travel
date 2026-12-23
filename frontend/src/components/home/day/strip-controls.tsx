"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";

/** Previous / next buttons for a horizontal strip (touch users swipe; these help mouse and keyboard users). */
export function StripControls({ target, previous, next }: { target: string; previous: string; next: string }) {
  const move = (direction: 1 | -1) => {
    const strip = document.getElementById(target);
    strip?.scrollBy({
      left: direction * strip.clientWidth * 0.8,
      behavior: "smooth"
    });
  };
  const button =
    "grid size-11 place-items-center rounded-full border border-current/30 transition-colors hover:bg-white/60";
  return (
    <div className="hidden gap-2 md:flex">
      <button aria-controls={target} aria-label={previous} className={button} onClick={() => move(-1)} type="button">
        <ArrowLeft aria-hidden="true" size={18} />
      </button>
      <button aria-controls={target} aria-label={next} className={button} onClick={() => move(1)} type="button">
        <ArrowRight aria-hidden="true" size={18} />
      </button>
    </div>
  );
}
