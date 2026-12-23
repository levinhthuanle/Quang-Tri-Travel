import type { MetadataRoute } from "next";
import { buildSitemap } from "@/lib/seo";

/**
 * Built from the backend's public lists (no visitor cookies: crawlers see the public catalog). Rendered per request,
 * not at build time (the backend is not reachable during `next build`); backend responses are cached for an hour.
 */
export const dynamic = "force-dynamic";
const revalidate = 3600;

const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");
const RESTAURANT_PAGE_SIZE = 48; // backend maximum for GET /restaurants
const MAX_RESTAURANT_PAGES = 50;

async function getData<T>(path: string): Promise<T> {
  const response = await fetch(`${BACKEND_URL}/api${path}`, {
    headers: { accept: "application/json" },
    next: { revalidate },
    signal: AbortSignal.timeout(10_000)
  });
  const body = (await response.json().catch(() => null)) as { ok?: boolean; data?: T } | null;
  if (!response.ok || !body?.ok || body.data === undefined) throw new Error(`GET ${path} -> ${response.status}`);
  return body.data;
}

async function restaurantSlugs(): Promise<string[]> {
  const slugs: string[] = [];
  for (let page = 1; page <= MAX_RESTAURANT_PAGES; page += 1) {
    const result = await getData<{ items: Array<{ slug: string }>; pagination: { totalPages: number } }>(
      `/restaurants?limit=${RESTAURANT_PAGE_SIZE}&page=${page}`
    );
    slugs.push(...result.items.map((item) => item.slug));
    if (page >= result.pagination.totalPages) break;
  }
  return slugs;
}

export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap({
    placeSlugs: async () => (await getData<Array<{ slug: string }>>("/places")).map((place) => place.slug),
    restaurantSlugs
  });
}
