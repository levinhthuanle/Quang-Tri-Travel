import type { Metadata } from "next";
import { Heart, MapPin, Search, Star, Timer } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { FavoriteButton } from "@/components/favorites/favorite-button";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { Badge, buttonVariants } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { RestaurantImage } from "@/components/restaurants/restaurant-image";
import { formatPriceRange, formatRating } from "@/lib/format";
import { cn } from "@/lib/utils";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";
import { hasRating, usefulDescription } from "@/modules/catalog/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("favorites.page");
  return { title: t("metaTitle") };
}

export default async function FavoritesPage() {
  const [favorites, t, tCommon, locale] = await Promise.all([
    backend.favorites(),
    getTranslations("favorites"),
    getTranslations("common"),
    getLocale()
  ]);
  const areaNames = favorites.map((favorite) => areaName(favorite.restaurant.area, locale));
  const rated = favorites.filter((favorite) => hasRating(favorite.restaurant));

  return (
    <AppShell>
      <PageContainer size="6xl">
        <header className="flex flex-col gap-4 rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-brand-strong">{t("page.eyebrow")}</p>
            <h1 className="mt-2 text-page-title text-content">{t("page.title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">{t("page.intro")}</p>
          </div>
          <Link className={buttonVariants({ size: "lg" })} href="/restaurants">
            <Search aria-hidden="true" size={18} />
            {t("page.browse")}
          </Link>
        </header>

        {favorites.length > 0 ? (
          <>
            <section className={cn("grid gap-3", rated.length > 0 ? "md:grid-cols-3" : "md:grid-cols-2")}>
              <div className="rounded-[24px] bg-surface-elevated/[0.65] p-4 shadow-panel">
                <p className="text-sm text-content-muted">{t("stats.saved")}</p>
                <p className="mt-1 text-2xl font-bold text-content">{favorites.length}</p>
              </div>
              <div className="rounded-[24px] bg-surface-elevated/[0.65] p-4 shadow-panel">
                <p className="text-sm text-content-muted">{t("stats.areas")}</p>
                <p className="mt-1 text-2xl font-bold text-content">{new Set(areaNames).size}</p>
              </div>
              {rated.length > 0 ? (
                <div className="rounded-[24px] bg-surface-elevated/[0.65] p-4 shadow-panel">
                  <p className="text-sm text-content-muted">{t("stats.averageRating")}</p>
                  <p className="mt-1 text-2xl font-bold text-content">
                    {formatRating(
                      rated.reduce((total, favorite) => total + Number(favorite.restaurant.ratingAverage), 0) /
                        rated.length,
                      locale
                    )}
                  </p>
                </div>
              ) : null}
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              {favorites.map((favorite) => {
                const restaurant = favorite.restaurant;
                const description = usefulDescription(restaurant.description);
                const price = formatPriceRange(restaurant, locale);

                return (
                  <article
                    className="overflow-hidden rounded-[28px] bg-surface-elevated/[0.65] shadow-panel"
                    key={favorite.restaurantId}
                  >
                    <Link href={{ pathname: "/restaurants/[slug]", params: { slug: restaurant.slug } }}>
                      <RestaurantImage
                        className="h-48 rounded-b-none"
                        imageClassName="transition duration-300 hover:scale-105"
                        restaurant={restaurant}
                        sizes="(max-width: 768px) 100vw, 50vw"
                      />
                    </Link>
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-1 text-sm text-content-muted">
                            <MapPin aria-hidden="true" size={15} />
                            {areaName(restaurant.area, locale)}
                          </p>
                          <Link
                            className="mt-1 block text-card-title text-content hover:text-brand-strong"
                            href={{ pathname: "/restaurants/[slug]", params: { slug: restaurant.slug } }}
                          >
                            {restaurant.name}
                          </Link>
                        </div>
                        <Heart className="shrink-0 text-danger" fill="currentColor" />
                      </div>
                      {description ? (
                        <p className="mt-3 line-clamp-2 text-sm leading-6 text-content-muted">{description}</p>
                      ) : null}
                      {hasRating(restaurant) || price ? (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          {hasRating(restaurant) ? (
                            <Badge variant="brand">
                              <Star aria-hidden="true" fill="currentColor" size={14} />
                              {formatRating(restaurant.ratingAverage, locale)}
                            </Badge>
                          ) : null}
                          {price ? (
                            <>
                              <Badge variant="success">{price}</Badge>
                              <Badge>
                                <Timer aria-hidden="true" size={13} />
                                {tCommon("minutes", { count: restaurant.averageMealMinutes })}
                              </Badge>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Link
                          className={cn(buttonVariants({ variant: "outline" }), "flex-1")}
                          href={{ pathname: "/restaurants/[slug]", params: { slug: restaurant.slug } }}
                        >
                          {t("page.viewDetails")}
                        </Link>
                        <FavoriteButton initialIsFavorite restaurantId={favorite.restaurantId} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid gap-5 rounded-[28px] bg-surface-elevated/[0.65] p-8 text-center shadow-panel md:grid-cols-[1fr_auto] md:text-left">
            <div>
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger md:mx-0">
                <Heart aria-hidden="true" fill="currentColor" size={24} />
              </div>
              <h2 className="mt-4 text-section-title text-content">{t("empty.title")}</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-content-muted">{t("empty.body")}</p>
            </div>
            <div className="flex items-center justify-center">
              <Link className={buttonVariants({ size: "lg" })} href="/restaurants">
                {t("empty.cta")}
              </Link>
            </div>
          </div>
        )}
      </PageContainer>
    </AppShell>
  );
}
