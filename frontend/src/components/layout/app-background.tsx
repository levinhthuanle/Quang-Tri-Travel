import Image from "next/image";

/**
 * Fixed page background (spec 001 FR-027): a Quảng Trị photo, softened so translucent panels stay readable.
 * Served through next/image (AVIF/WebP, responsive) instead of a raw CSS background, and never the LCP element.
 */
/** The homepage hero (owner's photo of a fishing village at sunrise), full resolution so next/image can serve
 * crisp 2560/3840 px renditions on large and high-density screens. */
export const APP_BACKGROUND_SRC = "/images/day/dawn-hero-original.jpg";

export function AppBackground({ src = APP_BACKGROUND_SRC }: { src?: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-base overflow-hidden">
      {/* Sharp, full-width rendition (the owner asked for a crisp photo). Low fetch priority so it never competes with
          page content; no CSS blur filter (a fixed full-screen blur is repainted on every scroll). */}
      <Image alt="" className="object-cover" fetchPriority="low" fill quality={85} sizes="100vw" src={src} />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,hsl(var(--color-canvas)/0.05),hsl(var(--color-canvas)/0.3))]" />
    </div>
  );
}
