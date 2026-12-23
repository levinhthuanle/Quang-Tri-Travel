import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { fold } from "@/components/places/fold";
import { PlacesExplorer, type PlaceView } from "@/components/places/places-explorer";
import { Link } from "@/i18n/navigation";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog.places");
  return { title: t("metaTitle"), description: t("intro") };
}

/** All real tourist places (GET /api/places), on a map and grouped by area. */
export default async function PlacesPage({ searchParams }: Props) {
  const [params, locale, t, places, areas] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations("catalog.places"),
    backend.places.list(),
    backend.areas()
  ]);

  const views: PlaceView[] = places
    .filter((p) => !p.isDemo)
    .map((p) => {
      const name = (locale === "en" && p.nameEn) || p.nameVi;
      const area = areaName(p.area, locale);
      return {
        slug: p.slug,
        name,
        subtitle: p.subtitleVi,
        excerpt: p.excerptVi,
        areaSlug: p.area.slug,
        areaName: area,
        latitude: p.latitude,
        longitude: p.longitude,
        image: p.image,
        search: fold(`${p.nameVi} ${p.nameEn ?? ""} ${p.address} ${area}`)
      };
    })
    // Places with a photo first inside each area.
    .sort((a, b) => Number(!a.image) - Number(!b.image));

  // Areas that have places, the busiest first.
  const areaOptions = areas
    .map((a) => ({ slug: a.slug, name: areaName(a, locale), count: views.filter((v) => v.areaSlug === a.slug).length }))
    .filter((a) => a.count > 0)
    .sort((a, b) => b.count - a.count);
  const area = first(params.area);

  return (
    <AppShell>
      <PageContainer>
        <header className="flex flex-col gap-3 rounded-[28px] bg-surface-elevated/[0.88] p-5 shadow-panel md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
            <h1 className="mt-2 text-page-title text-content">{t("title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">{t("intro")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              className="rounded-app border border-line bg-surface-elevated px-4 py-3 text-sm font-bold text-brand-strong shadow-sm"
              href="/tour-generator"
            >
              {t("planTrip")}
            </Link>
            <Link
              className="rounded-app bg-surface-inverse px-4 py-3 text-sm font-bold text-content-inverse shadow-sm"
              href="/"
            >
              {t("home")}
            </Link>
          </div>
        </header>

        <PlacesExplorer
          areas={areaOptions}
          initial={{ area: areaOptions.some((a) => a.slug === area) ? area : "", q: first(params.q).slice(0, 100) }}
          labels={{
            search: t("search"),
            searchPlaceholder: t("searchPlaceholder"),
            area: t("area"),
            allAreas: t("allAreas"),
            summary: t("summary", { count: "{count}" }),
            emptyTitle: t("emptyTitle"),
            emptyBody: t("emptyBody"),
            clear: t("clear"),
            showOnMap: t("showOnMap"),
            open: t("open"),
            mapLabel: t("mapLabel")
          }}
          places={views}
        />
      </PageContainer>
    </AppShell>
  );
}
