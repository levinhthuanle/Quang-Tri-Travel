import { ArrowLeft, Camera, Clock, MapPinned, Route, Utensils } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { localizeReason } from "@/components/tours/tour-reason";
import { AppImage } from "@/components/common/app-image";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { TourActions } from "@/components/tours/tour-actions";
import { TourPlanEditor } from "@/components/tours/tour-plan-editor";
import { isPlaceStop, stopCostLabel, stopHref, stopName, totalCostLabel } from "@/components/tours/tour-stop";
import { Badge, buttonVariants } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { areaName, DEFAULT_AREA_IMAGE } from "@/modules/areas/shared";
import { resolveRestaurantImage } from "@/modules/media/shared";
import { formatNumber, formatTime, type FormatLocale } from "@/lib/format";
import { backend } from "@/lib/api/backend";

type TourDetailPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export async function generateMetadata({ params }: TourDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const tour = await backend.tours.get(id);
  if (tour) return { title: tour.title };
  const t = await getTranslations("tours.meta");
  return { title: t("historyTitle") };
}

export default async function TourDetailPage({ params }: TourDetailPageProps) {
  const { id } = await params;
  const tour = await backend.tours.get(id);
  if (!tour) notFound();
  const [rawLocale, t, tStats, tStop, tCommon, tEnums] = await Promise.all([
    getLocale(),
    getTranslations("tours.detail"),
    getTranslations("tours.stats"),
    getTranslations("tours.stop"),
    getTranslations("common"),
    getTranslations("enums")
  ]);
  const locale = rawLocale as FormatLocale;
  const unknownCostStops = tour.summary.unknownCostStops ?? 0;
  const restaurantOptions = (await backend.restaurants.map(80))
    .filter((restaurant) => !tour.areaId || restaurant.area.id === tour.areaId)
    .map((restaurant) => ({
      id: restaurant.id,
      name: restaurant.name,
      minPrice: restaurant.minPrice,
      maxPrice: restaurant.maxPrice,
      hasPriceInfo: restaurant.hasPriceInfo !== false,
      averageMealMinutes: restaurant.averageMealMinutes
    }));
  const cityImage = tour.area?.backgroundImage ?? DEFAULT_AREA_IMAGE;

  return (
    <AppShell clientNamespaces={["tours"]}>
      <PageContainer size="6xl">
        <header className="overflow-hidden rounded-[28px] bg-surface-elevated/[0.65] shadow-panel">
          <AppImage
            alt={cityImage.alt}
            className="h-52 rounded-b-none"
            imageClassName="brightness-[0.82]"
            priority
            src={cityImage.src}
          />
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="p-5 md:p-6">
              <Link className="inline-flex items-center gap-2 text-sm font-bold text-brand-strong" href="/tours">
                <ArrowLeft aria-hidden="true" size={16} />
                {t("backToHistory")}
              </Link>
              <p className="mt-4 text-sm font-semibold uppercase text-brand-strong">
                {tour.area ? areaName(tour.area, locale) : "Quảng Trị"}
              </p>
              <h1 className="mt-2 text-page-title text-content">{tour.title}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                {t("startsAt", { address: tour.startAddress })}
              </p>
            </div>
            <div className="px-5 pb-5 md:p-6">
              <TourActions tourId={tour.id} />
            </div>
          </div>

          <div className="grid gap-3 px-5 pb-5 md:grid-cols-4 md:px-6 md:pb-6">
            <div className="rounded-app bg-surface-muted p-4">
              <p className="text-sm text-content-muted">{tStats("totalCost")}</p>
              <p className="mt-1 text-2xl font-bold text-content">
                {totalCostLabel(tour.totalCost, unknownCostStops, locale, tStats("priceUnknown"))}
              </p>
              {unknownCostStops > 0 && tour.totalCost > 0 ? (
                <p className="mt-1 text-xs text-content-muted">
                  {tStats("unknownCostNote", { count: unknownCostStops })}
                </p>
              ) : null}
            </div>
            <div className="rounded-app bg-surface-muted p-4">
              <p className="text-sm text-content-muted">{tStats("travelTime")}</p>
              <p className="mt-1 text-2xl font-bold text-content">
                {tCommon("minutes", { count: tour.totalTravelMinutes })}
              </p>
            </div>
            <div className="rounded-app bg-surface-muted p-4">
              <p className="text-sm text-content-muted">{tStats("distance")}</p>
              <p className="mt-1 text-2xl font-bold text-content">
                {tStats("approxKm", { value: formatNumber(tour.totalDistanceKm, locale) })}
              </p>
            </div>
            <div className="rounded-app bg-surface-muted p-4">
              <p className="text-sm text-content-muted">{tStats("stops")}</p>
              <p className="mt-1 text-2xl font-bold text-content">{tour.summary.stopCount}</p>
            </div>
          </div>
        </header>

        <TourPlanEditor
          initialStops={tour.stops.map((stop) => ({
            id: stop.id,
            restaurantId: stop.restaurantId,
            placeId: stop.placeId,
            placeName: stop.place ? stopName(stop, locale) : null,
            mealType: stop.mealType,
            plannedArrivalAt: stop.plannedArrivalAt,
            estimatedMealMinutes: stop.estimatedMealMinutes,
            estimatedCost: stop.estimatedCost,
            reason: stop.reason
          }))}
          numberOfPeople={tour.numberOfPeople}
          restaurantOptions={restaurantOptions}
          title={tour.title}
          tourId={tour.id}
        />

        <section className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel md:p-6">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-brand-strong">{t("itinerary")}</p>
              <h2 className="mt-1 text-section-title text-content">{t("timeline")}</h2>
            </div>
            <Badge variant="info">
              <Route aria-hidden="true" size={13} />
              {t("orderedByArrival")}
            </Badge>
          </div>

          <div className="mt-5 space-y-4">
            {tour.stops.map((stop) => {
              const isPlace = isPlaceStop(stop);
              const name = stopName(stop, locale);
              const href = stopHref(stop);
              const cost = stopCostLabel(stop, locale, tStats("priceUnknown"));
              const stopImage =
                isPlace && stop.place?.image
                  ? { src: stop.place.image.url, alt: stop.place.image.alt }
                  : resolveRestaurantImage({
                      name,
                      imageAlt: stop.restaurant?.images[0]?.alt,
                      imageUrl: stop.restaurant?.images[0]?.url,
                      tags: stop.restaurant?.tags.map((tag) => tag.name) ?? []
                    });

              return (
                <article
                  className="grid gap-4 rounded-app border border-line bg-surface-elevated p-4 md:grid-cols-[92px_150px_1fr_auto]"
                  key={stop.id}
                >
                  <div className="md:border-r md:border-line md:pr-4">
                    <p className="text-sm font-bold text-brand-strong">
                      {isPlace || !stop.mealType ? tStop("sightseeing") : tEnums(`mealType.${stop.mealType}`)}
                    </p>
                    <p className="mt-1 text-sm text-content-muted">{formatTime(stop.plannedArrivalAt, locale)}</p>
                  </div>
                  <AppImage
                    alt={stopImage.alt}
                    className="h-36 md:h-full"
                    sizes="(max-width: 768px) 100vw, 150px"
                    src={stopImage.src}
                  />
                  <div>
                    <Link className="text-card-title text-content hover:text-brand-strong" href={href}>
                      {name}
                    </Link>
                    <p className="mt-2 text-sm leading-6 text-content-muted">
                      {localizeReason(
                        stop.reason,
                        (key, values) => tStop(`reasons.${key}`, values),
                        (meal) => tEnums(`mealType.${meal}` as Parameters<typeof tEnums>[0])
                      )}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge>
                        <Clock aria-hidden="true" size={13} />
                        {isPlace
                          ? tStop("visitMinutes", { count: stop.estimatedMealMinutes })
                          : t("eatMinutes", { count: stop.estimatedMealMinutes })}
                      </Badge>
                      <Badge>
                        <MapPinned aria-hidden="true" size={13} />
                        {t("fromPreviousKm", { value: formatNumber(stop.distanceFromPreviousKm, locale) })}
                      </Badge>
                      {stop.restaurant ? (
                        <Badge variant="brand">
                          <Utensils aria-hidden="true" size={13} />
                          {tEnums(`restaurantType.${stop.restaurant.type}`)}
                        </Badge>
                      ) : (
                        <Badge variant="info">
                          <Camera aria-hidden="true" size={13} />
                          {tStop("place")}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-row items-center justify-between gap-3 md:flex-col md:items-end">
                    {cost ? (
                      <p className={`font-bold ${stop.isCostKnown ? "text-success" : "text-content-muted"}`}>{cost}</p>
                    ) : (
                      <span />
                    )}
                    <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={href}>
                      {t("details")}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </PageContainer>
    </AppShell>
  );
}
