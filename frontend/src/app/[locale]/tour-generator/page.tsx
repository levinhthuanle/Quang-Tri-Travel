import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { TourGeneratorForm } from "@/components/tours/tour-generator-form";
import { TripAssistant } from "@/components/tours/trip-assistant";
import { Link } from "@/i18n/navigation";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tours.meta");
  return { title: t("generatorTitle") };
}

export default async function TourGeneratorPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const [locale, t, params] = await Promise.all([getLocale(), getTranslations("tours.generator"), searchParams]);
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const question = raw?.trim().slice(0, 1000) || null;
  const activeAreas = await backend.areas();
  const areas = activeAreas.map((area) => ({
    id: area.id,
    slug: area.slug,
    displayName: areaName(area, locale),
    latitude: area.latitude,
    longitude: area.longitude
  }));
  // Pre-select the area with the most to plan with (restaurants first, then tourist places).
  const busiest = [...activeAreas].sort(
    (a, b) =>
      (b.catalogCounts?.restaurants ?? 0) - (a.catalogCounts?.restaurants ?? 0) ||
      (b.catalogCounts?.places ?? 0) - (a.catalogCounts?.places ?? 0)
  )[0];

  return (
    <AppShell clientNamespaces={["tours"]}>
      <PageContainer>
        <header className="flex flex-col gap-3 rounded-[28px] bg-white/85 p-5 shadow-panel md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
            <h1 className="mt-2 text-3xl font-bold md:text-4xl">{t("title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">{t("description")}</p>
          </div>
          <Link className="rounded-2xl bg-ink px-4 py-3 text-sm font-bold text-white" href="/tours">
            {t("history")}
          </Link>
        </header>

        <TripAssistant question={question} />

        <TourGeneratorForm areas={areas} defaultAreaId={busiest?.id} />
      </PageContainer>
    </AppShell>
  );
}
