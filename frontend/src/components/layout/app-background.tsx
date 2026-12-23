import Image from "next/image";

/**
 * Fixed page background (spec 001 FR-027): a Quảng Trị photo, softened so translucent panels stay readable.
 * Served through next/image (AVIF/WebP, responsive) instead of a raw CSS background, and never the LCP element.
 */
/** Owner's portrait photo (boats on a Quảng Trị beach); framed on the horizon and boats on wide screens. */
export const APP_BACKGROUND_SRC = "/images/background/bg-2.jpg";

export function AppBackground({ src = APP_BACKGROUND_SRC }: { src?: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-base overflow-hidden">
      {/* No CSS blur filter: on a fixed full-screen layer it is repainted on every scroll and stalled LCP on
          throttled phones. A small rendition scaled up gives a naturally soft look for free. */}
      <Image alt="" className="object-cover object-[50%_70%]" fetchPriority="low" fill quality={40} sizes="360px" src={src} />
      <div className="absolute inset-0 bg-canvas/60" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,hsl(var(--color-canvas)/0.15),hsl(var(--color-canvas)/0.45))]" />
    </div>
  );
}
