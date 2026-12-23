"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/common/brand-logo";

const MAX_WAIT_MS = 3000;

/**
 * A short loading screen while the full-resolution hero photo arrives (owner request: the photo must be as sharp
 * as possible; a 1–2 s wait is fine). It lifts when the photo has loaded, or after 3 s whatever happens. Without
 * JavaScript, CSS lifts it after 3.5 s (day.css), so nobody is ever stuck behind it.
 */
export function HeroLoader({ brand, slogan, label }: { brand: string; slogan: string; label: string }) {
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const image = document.querySelector<HTMLImageElement>("img[data-hero-image]");
    const finish = () => setDone(true);
    const timer = window.setTimeout(finish, MAX_WAIT_MS);
    if (!image || (image.complete && image.naturalWidth > 0)) finish();
    else {
      image.addEventListener("load", finish, { once: true });
      image.addEventListener("error", finish, { once: true });
    }
    return () => {
      window.clearTimeout(timer);
      image?.removeEventListener("load", finish);
      image?.removeEventListener("error", finish);
    };
  }, []);

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setGone(true), 700);
    return () => window.clearTimeout(timer);
  }, [done]);

  if (gone) return null;
  return (
    <div
      aria-busy={!done}
      aria-label={label}
      className={`hero-loader fixed inset-0 z-[60] grid place-items-center bg-[#10131a] text-white transition-opacity duration-700 ${done ? "pointer-events-none opacity-0" : "opacity-100"}`}
      role="status"
    >
      <div className="flex flex-col items-center text-center">
        <BrandLogo className="size-16" priority />
        <p className="d-display mt-6 text-4xl md:text-5xl">{brand}</p>
        <p className="mt-2 text-sm text-white/70">{slogan}</p>
        <span aria-hidden="true" className="mt-8 block h-[3px] w-40 overflow-hidden rounded-full bg-white/15">
          <span className="hero-loader-bar block h-full w-1/3 rounded-full bg-[#e0952b]" />
        </span>
      </div>
    </div>
  );
}
