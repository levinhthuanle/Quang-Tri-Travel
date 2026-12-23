/**
 * next/image loader (next.config.ts `images.loaderFile`).
 * - Real catalog photos (/api/media/catalog/...) and photos uploaded from the admin panel (/api/media/uploads/...) are
 *   resized by the backend, which caches WebP copies on disk.
 *   Next's own optimizer cannot fetch them: its internal request skips the /api rewrite and gets an error page.
 * - Everything else goes through the built-in optimizer (/_next/image) exactly as before.
 */
type LoaderProps = { src: string; width: number; quality?: number };

/** Must match next.config.ts `images.qualities`; the optimizer rejects any other value with a 400. */
const QUALITIES = [40, 60, 75, 85];
const snapQuality = (q = 75) => QUALITIES.reduce((best, x) => (Math.abs(x - q) < Math.abs(best - q) ? x : best));

export default function imageLoader({ src, width, quality }: LoaderProps): string {
  if (src.startsWith("/api/media/catalog/") || src.startsWith("/api/media/uploads/")) {
    return `${src}${src.includes("?") ? "&" : "?"}w=${width}`;
  }
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${snapQuality(quality)}`;
}
