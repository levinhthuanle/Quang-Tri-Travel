import { ArrowRight, CalendarDays, MapPinned, Plus, Route } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AppImage } from "@/components/common/app-image";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { Badge, buttonVariants } from "@/components/ui";
import { stopName, totalCostLabel } from "@/components/tours/tour-stop";
import { Link } from "@/i18n/navigation";
import { areaName, DEFAULT_AREA_IMAGE } from "@/modules/areas/shared";
import { formatNumber, type FormatLocale } from "@/lib/format";
import { backend } from "@/lib/api/backend";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tours.meta");
  return { title: t("historyTitle") };
}

export default async function TourHistoryPage() {
  const [tours, rawLocale, t, tStats, tCommon] = await Promise.all([
    backend.tours.list(),
    getLocale(),
    getTranslations("tours.history"),
    getTranslations("tours.stats"),
    getTranslations("common")
  ]);
  const locale = rawLocale as FormatLocale;
  const areaNames = tours.map((tour) => (tour.area ? areaName(tour.area, locale) : "Quảng Trị"));

  return (
    <AppShell clientNamespaces={["tours"]}>
      <PageContainer size="6xl">
        <header className="flex flex-col gap-4 rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
            <h1 className="mt-2 text-page-title text-content">{t("title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">{t("description")}</p>
          </div>
          <Link className={buttonVariants({ size: "lg" })} href="/tour-generator">
            <Plus aria-hidden="true" size={18} />
            {t("createNew")}
          </Link>
        </header>

        {tours.length > 0 ? (
          <>
            <section className="grid gap-3 md:grid-cols-3">
              <div className="rounded-[24px] bg-surface-elevated/[0.65] p-4 shadow-panel">
                <p className="text-sm text-content-muted">{t("savedTours")}</p>
                <p className="mt-1 text-2xl font-bold text-content">{tours.length}</p>
              </div>
              <div className="rounded-[24px] bg-surface-elevated/[0.65] p-4 shadow-panel">
                <p className="text-sm text-content-muted">{t("areas")}</p>
                <p className="mt-1 text-2xl font-bold text-content">{new Set(areaNames).size}</p>
              </div>
              <div className="rounded-[24px] bg-surface-elevated/[0.65] p-4 shadow-panel">
                <p className="text-sm text-content-muted">{t("totalStops")}</p>
                <p className="mt-1 text-2xl font-bold text-content">
                  {tours.reduce((total, tour) => total + tour.summary.stopCount, 0)}
                </p>
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              {tours.map((tour) => {
                const cityImage = tour.area?.backgroundImage ?? DEFAULT_AREA_IMAGE;

                return (
                  <Link
                    className="group overflow-hidden rounded-[28px] bg-surface-elevated/[0.65] shadow-panel transition motion-safe:hover:-translate-y-0.5"
                    href={{ pathname: "/tours/[id]", params: { id: tour.id } }}
                    key={tour.id}
                  >
                    <AppImage
                      alt={cityImage.alt}
                      className="h-44 rounded-b-none"
                      imageClassName="transition duration-300 group-hover:scale-105"
                      src={cityImage.src}
                    />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-brand-strong">
                            {tour.area ? areaName(tour.area, locale) : "Quảng Trị"}
                          </p>
                          <h2 className="mt-1 text-card-title text-content">{tour.title}</h2>
                        </div>
                        <CalendarDays className="shrink-0 text-brand" aria-hidden="true" />
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                        <div className="rounded-app bg-surface-muted p-3">
                          <p className="text-content-muted">{tStats("cost")}</p>
                          <p className="font-bold text-content">
                            {totalCostLabel(
                              tour.totalCost,
                              tour.summary.unknownCostStops ?? 0,
                              locale,
                              tStats("priceUnknown")
                            )}
                          </p>
                        </div>
                        <div className="rounded-app bg-surface-muted p-3">
                          <p className="text-content-muted">{tStats("distance")}</p>
                          <p className="font-bold text-content">
                            {tCommon("km", { value: formatNumber(tour.totalDistanceKm, locale) })}
                          </p>
                        </div>
                        <div className="rounded-app bg-surface-muted p-3">
                          <p className="text-content-muted">{tStats("stops")}</p>
                          <p className="font-bold text-content">{tour.summary.stopCount}</p>
                        </div>
                      </div>
                      <p className="mt-4 line-clamp-2 text-sm leading-6 text-content-muted">
                        {tour.stops.map((stop) => stopName(stop, locale)).join(" -> ")}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <Badge variant="info">
                          <Route aria-hidden="true" size={13} />
                          {t("travelMinutes", { count: tour.totalTravelMinutes })}
                        </Badge>
                        <span className="inline-flex items-center gap-2 text-sm font-bold text-brand-strong">
                          {t("viewRoute")}
                          <ArrowRight aria-hidden="true" className="transition group-hover:translate-x-0.5" size={16} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid gap-5 rounded-[28px] bg-surface-elevated/[0.65] p-8 text-center shadow-panel md:grid-cols-[1fr_auto] md:text-left">
            <div>
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand-strong md:mx-0">
                <MapPinned aria-hidden="true" size={24} />
              </div>
              <h2 className="mt-4 text-section-title text-content">{t("empty.title")}</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-content-muted">{t("empty.body")}</p>
            </div>
            <div className="flex items-center justify-center">
              <Link className={buttonVariants({ size: "lg" })} href="/tour-generator">
                {t("empty.cta")}
              </Link>
            </div>
          </div>
        )}
      </PageContainer>
    </AppShell>
  );
}
