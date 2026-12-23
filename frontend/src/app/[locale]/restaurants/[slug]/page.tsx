import type { Metadata } from "next";
import { Clock, MapPin, Star, Utensils } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AppImage } from "@/components/common/app-image";
import { FavoriteButton } from "@/components/favorites/favorite-button";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { ReviewForm } from "@/components/reviews/review-form";
import { Badge } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { resolveFoodImage } from "@/modules/media/shared";
import { formatPriceRange, formatRating, formatVnd } from "@/lib/format";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";
import { tagLabel } from "@/i18n/tag-label";

type RestaurantDetailPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export async function generateMetadata({ params }: RestaurantDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const restaurant = await backend.restaurants.get(slug);
  if (restaurant) return { title: restaurant.name };
  const t = await getTranslations("catalog.detail");
  return { title: t("notFoundTitle") };
}

export default async function RestaurantDetailPage({ params }: RestaurantDetailPageProps) {
  const { slug } = await params;
  const restaurant = await backend.restaurants.get(slug);
  if (!restaurant) notFound();
  const [t, tBadge, tCommon, tEnums, locale] = await Promise.all([
    getTranslations("catalog.detail"),
    getTranslations("catalog.badge"),
    getTranslations("common"),
    getTranslations("enums"),
    getLocale()
  ]);
  const heroImage = restaurant.image;
  // Guest mode: every visitor can favorite and review; the backend answers for the current session.
  const { isFavorite: favorite, ownReview } = restaurant.viewer;

  return (
    <AppShell>
      <PageContainer size="6xl">
        <header className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
          <Link className="text-sm font-bold text-brand-strong" href="/restaurants">
            {t("back")}
          </Link>
          <div className="mt-4">
            <FavoriteButton initialIsFavorite={favorite} restaurantId={restaurant.id} />
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_320px]">
            <div>
              <p className="flex items-center gap-2 text-sm text-stone-500">
                <MapPin size={16} />
                {restaurant.address}
              </p>
              <h1 className="mt-2 text-3xl font-bold md:text-4xl">{restaurant.name}</h1>
              <p className="mt-3 max-w-3xl leading-7 text-stone-600">{restaurant.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {restaurant.tags.map((tag) => (
                  <Badge key={tag.id} variant="brand">
                    {tagLabel(tEnums, tag.name)}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="rounded-[28px] bg-surface-muted p-4">
              <AppImage
                alt={heroImage.alt}
                className="aspect-[4/3] rounded-2xl"
                priority
                sizes="(max-width: 1024px) 100vw, 320px"
                src={heroImage.src}
              />
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-app bg-surface-elevated p-3">
                  <p className="text-content-muted">{t("rating")}</p>
                  <p className="mt-1 flex items-center gap-1 text-xl font-bold">
                    <Star size={17} fill="currentColor" />
                    {formatRating(restaurant.ratingAverage, locale)}
                  </p>
                </div>
                <div className="rounded-app bg-surface-elevated p-3">
                  <p className="text-content-muted">{t("mealTime")}</p>
                  <p className="mt-1 flex items-center gap-1 text-xl font-bold">
                    <Clock size={17} />
                    {restaurant.hasPriceInfo === false ? "—" : tCommon("minutes", { count: restaurant.averageMealMinutes })}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <section className="space-y-5">
            {restaurant.menuImages && restaurant.menuImages.length > 0 ? (
              <div className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
                <h2 className="text-2xl font-bold">{t("menuPhotos")}</h2>
                <p className="mt-1 text-sm text-content-muted">{t("menuPhotosNote")}</p>
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {restaurant.menuImages.map((image) => (
                    <li key={image.id}>
                      <a className="block" href={image.url} rel="noreferrer" target="_blank">
                        <AppImage alt={image.alt} className="aspect-[3/4] rounded-app-sm" sizes="(min-width: 640px) 30vw, 45vw" src={image.url} />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {restaurant.menuCategories.length > 0 ? (
            <div className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
              <h2 className="text-2xl font-bold">{t("menu")}</h2>
              <div className="mt-4 space-y-5">
                {restaurant.menuCategories.map((category) => (
                  <div key={category.id}>
                    <h3 className="font-bold text-brand-strong">{category.name}</h3>
                    <div className="mt-3 grid gap-3">
                      {category.items.map((item) => {
                        const foodImage = resolveFoodImage({
                          name: item.name,
                          tags: restaurant.tags.map((tag) => tag.name)
                        });

                        return (
                        <article className="grid gap-3 rounded-app border border-line bg-surface-elevated p-3 md:grid-cols-[92px_1fr_auto]" key={item.id}>
                          <AppImage
                            alt={foodImage.alt}
                            className="aspect-square rounded-app-sm"
                            sizes="92px"
                            src={foodImage.src}
                          />
                          <div className="flex items-start justify-between gap-3 md:contents">
                            <div>
                              <h4 className="font-bold">{item.name}</h4>
                              <p className="mt-1 text-sm text-content-muted">{item.description}</p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {item.isVegetarian ? <Badge variant="success">{tBadge("vegetarian")}</Badge> : null}
                                {item.isSpicy ? <Badge variant="danger">{tBadge("spicy")}</Badge> : null}
                              </div>
                            </div>
                            <p className="shrink-0 font-bold text-success">{formatVnd(item.price, locale)}</p>
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            ) : null}

            <div className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
              <h2 className="text-2xl font-bold">{t("reviews")}</h2>
              <div className="mt-4 space-y-3">
                {restaurant.reviews.length > 0 ? (
                  restaurant.reviews.map((review) => (
                    <article className="rounded-app border border-line bg-surface-elevated p-4" key={review.id}>
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-bold">{review.user.fullName}</p>
                        <span className="flex items-center gap-1 text-sm font-bold text-brand-strong">
                          <Star size={14} fill="currentColor" />
                          {review.rating}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-content-muted">{review.comment}</p>
                    </article>
                  ))
                ) : (
                  <p className="rounded-app bg-surface-muted p-4 text-sm text-content-muted">{t("noReviews")}</p>
                )}
              </div>
            </div>
            <ReviewForm existingReview={ownReview} restaurantId={restaurant.id} />
          </section>

          <aside className="space-y-5">
            <div className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
              <h2 className="text-2xl font-bold">{t("details")}</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-content-muted">{t("area")}</dt>
                  <dd className="font-bold">{areaName(restaurant.area, locale)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-content-muted">{t("type")}</dt>
                  <dd className="font-bold">{tEnums(`restaurantType.${restaurant.type}`)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-content-muted">{t("price")}</dt>
                  <dd className="font-bold">
                    {formatPriceRange(restaurant, locale) ?? tCommon("priceUnknown")}
                  </dd>
                </div>
                {restaurant.phone ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-content-muted">{t("phone")}</dt>
                    <dd className="text-right font-bold">
                      {restaurant.phone.split(", ").map((phone) => (
                        <a className="block text-brand-strong underline-offset-4 hover:underline" href={`tel:${phone}`} key={phone}>
                          {phone}
                        </a>
                      ))}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <dt className="text-content-muted">{t("coordinates")}</dt>
                  <dd className="font-bold">
                    {restaurant.latitude.toFixed(4)}, {restaurant.longitude.toFixed(4)}
                  </dd>
                </div>
              </dl>
            </div>

            {restaurant.openingHours.length > 0 ? (
            <div className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
              <h2 className="text-2xl font-bold">{t("openingHours")}</h2>
              <div className="mt-4 space-y-2 text-sm">
                {restaurant.openingHours.map((hour) => (
                  <div className="flex items-center justify-between gap-3 rounded-app bg-surface-muted px-3 py-2" key={hour.id}>
                    <span className="font-semibold">{tEnums(`weekday.${hour.dayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6}`)}</span>
                    <span className="text-content-muted">
                      {hour.isClosed ? t("closed") : t("hours", { open: hour.openTime, close: hour.closeTime })}
                      {!hour.isClosed && hour.breakStart
                        ? t("break", { start: hour.breakStart, end: hour.breakEnd ?? "" })
                        : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            ) : null}

            {restaurant.culturalStory || restaurant.eatingTips ? (
            <div className="rounded-[28px] bg-ink p-5 text-white shadow-panel">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <Utensils />
                {t("culturalNote")}
              </h2>
              <p className="mt-3 text-sm leading-6 text-stone-200">{restaurant.culturalStory}</p>
              <p className="mt-3 text-sm leading-6 text-clay-100">{restaurant.eatingTips}</p>
            </div>
            ) : null}
          </aside>
        </div>
      </PageContainer>
    </AppShell>
  );
}
