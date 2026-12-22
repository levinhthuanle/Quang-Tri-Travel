import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { SmartFoodMapDynamic } from "@/components/map/smart-food-map-dynamic";
import { Link } from "@/i18n/navigation";
import { areaName } from "@/modules/areas/shared";
import { backend } from "@/lib/api/backend";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("map");
  return { title: t("metaTitle") };
}

export default async function MapPage() {
  const [items, areas, locale, t, tNav] = await Promise.all([
    backend.restaurants.map(80),
    backend.areas(),
    getLocale(),
    getTranslations("map"),
    getTranslations("nav")
  ]);
  const areaOptions = areas.map((area) => ({ slug: area.slug, displayName: areaName(area, locale) }));

  return (
    <AppShell>
      <PageContainer>
        <header className="flex flex-col gap-3 rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
            <h1 className="mt-2 text-page-title text-content">{t("title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
              {t("subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className="rounded-app border border-line bg-surface-elevated px-4 py-3 text-sm font-bold text-brand-strong shadow-sm" href="/restaurants">
              {t("restaurantList")}
            </Link>
            <Link className="rounded-app bg-surface-inverse px-4 py-3 text-sm font-bold text-content-inverse shadow-sm" href="/">
              {tNav("home")}
            </Link>
          </div>
        </header>

        <SmartFoodMapDynamic areas={areaOptions} restaurants={items} />
      </PageContainer>
    </AppShell>
  );
}
