import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { RestaurantCard } from "@/components/restaurants/restaurant-card";
import { RestaurantFilters } from "@/components/restaurants/restaurant-filters";
import { Link } from "@/i18n/navigation";
import { areaName } from "@/modules/areas/shared";
import { backend } from "@/lib/api/backend";
import { restaurantListQuerySchema } from "@/modules/catalog/shared";

type RestaurantsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog.list");
  return { title: t("metaTitle") };
}

function pageHref(params: Record<string, string | string[] | undefined>, page: number) {
  const query: Record<string, string> = {};

  for (const [key, value] of Object.entries(params)) {
    if (key === "page") continue;
    const param = firstParam(value);
    if (param) query[key] = param;
  }

  if (page > 1) query.page = String(page);

  return { pathname: "/restaurants" as const, query };
}

function pageNumbers(currentPage: number, totalPages: number) {
  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  return Array.from(pages)
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);
}

export default async function RestaurantsPage({ searchParams }: RestaurantsPageProps) {
  const params = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("catalog.list"), getLocale()]);
  const rawQuery = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, firstParam(value) ?? ""]));
  const query = restaurantListQuerySchema.parse(rawQuery);
  const { q, area, type, priceRange, vegetarian, spicy, minRating, page, limit } = query;
  const [{ items, pagination }, areas] = await Promise.all([
    backend.restaurants.list({ q, area, type, priceRange, vegetarian, spicy, minRating, page, limit }),
    backend.areas()
  ]);
  const areaOptions = areas.map((area) => ({ slug: area.slug, displayName: areaName(area, locale) }));

  return (
    <AppShell>
      <PageContainer>
        <header className="rounded-[28px] bg-surface-elevated/[0.88] p-5 shadow-panel">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
              <h1 className="mt-2 text-page-title text-content">{t("title")}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">{t("intro")}</p>
            </div>
            <Link className="rounded-app bg-surface-inverse px-4 py-3 text-sm font-bold text-content-inverse" href="/">
              {t("dashboardLink")}
            </Link>
          </div>
        </header>

        <RestaurantFilters
          areas={areaOptions}
          defaults={{
            q: query.q,
            area: query.area,
            type: query.type,
            priceRange: query.priceRange,
            vegetarian: rawQuery.vegetarian,
            spicy: rawQuery.spicy,
            minRating: rawQuery.minRating
          }}
          showPriceAndRating={
            Boolean(priceRange || minRating) || items.some((r) => r.hasPriceInfo || r.ratingCount > 0)
          }
        />

        <div className="rounded-[24px] bg-surface-elevated/[0.88] px-4 py-3 text-sm font-semibold text-content-muted shadow-panel">
          {t("summary", {
            shown: items.length,
            total: pagination.total,
            page: pagination.page,
            totalPages: pagination.totalPages
          })}
        </div>

        <RestaurantPagination pagination={pagination} params={params} />

        {items.length > 0 ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {items.map((restaurant) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>
        ) : (
          <div className="rounded-[28px] bg-surface-elevated/[0.88] p-8 text-center shadow-panel">
            <h2 className="text-section-title text-content">{t("emptyTitle")}</h2>
            <p className="mt-2 text-sm text-content-muted">{t("emptyBody")}</p>
          </div>
        )}

        <RestaurantPagination pagination={pagination} params={params} />
      </PageContainer>
    </AppShell>
  );
}

async function RestaurantPagination({
  pagination,
  params
}: {
  pagination: {
    page: number;
    totalPages: number;
    total: number;
  };
  params: Record<string, string | string[] | undefined>;
}) {
  if (pagination.totalPages <= 1) return null;

  const [t, tCommon] = await Promise.all([getTranslations("catalog.list"), getTranslations("common")]);

  const pages = pageNumbers(pagination.page, pagination.totalPages);
  const canGoPrevious = pagination.page > 1;
  const canGoNext = pagination.page < pagination.totalPages;

  return (
    <nav
      aria-label={t("paginationLabel")}
      className="flex flex-col gap-3 rounded-[24px] bg-surface-elevated/[0.88] px-4 py-3 shadow-panel md:flex-row md:items-center md:justify-between"
    >
      <p className="text-sm font-semibold text-content-muted">
        {t("pageOf", { page: pagination.page, totalPages: pagination.totalPages })}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {canGoPrevious ? (
          <Link
            className="inline-flex items-center gap-2 rounded-app bg-surface px-4 py-2 text-sm font-bold text-brand-strong shadow-sm transition hover:text-content"
            href={pageHref(params, pagination.page - 1)}
          >
            <ChevronLeft size={16} />
            {tCommon("previous")}
          </Link>
        ) : (
          <span className="inline-flex items-center gap-2 rounded-app bg-surface-muted px-4 py-2 text-sm font-bold text-content-subtle">
            <ChevronLeft size={16} />
            {tCommon("previous")}
          </span>
        )}

        {pages.map((page, index) => {
          const previousPage = pages[index - 1];
          const showGap = previousPage !== undefined && page - previousPage > 1;

          return (
            <span className="flex items-center gap-2" key={page}>
              {showGap ? <span className="px-1 text-sm font-bold text-stone-400">...</span> : null}
              <Link
                aria-current={page === pagination.page ? "page" : undefined}
                className={`grid size-10 place-items-center rounded-2xl text-sm font-bold transition ${
                  page === pagination.page
                    ? "bg-surface-inverse text-content-inverse"
                    : "bg-surface text-brand-strong shadow-sm hover:text-content"
                }`}
                href={pageHref(params, page)}
              >
                {page}
              </Link>
            </span>
          );
        })}

        {canGoNext ? (
          <Link
            className="inline-flex items-center gap-2 rounded-app bg-surface-inverse px-4 py-2 text-sm font-bold text-content-inverse shadow-sm transition hover:bg-brand-strong"
            href={pageHref(params, pagination.page + 1)}
          >
            {tCommon("next")}
            <ChevronRight size={16} />
          </Link>
        ) : (
          <span className="inline-flex items-center gap-2 rounded-app bg-surface-muted px-4 py-2 text-sm font-bold text-content-subtle">
            {tCommon("next")}
            <ChevronRight size={16} />
          </span>
        )}
      </div>
    </nav>
  );
}
