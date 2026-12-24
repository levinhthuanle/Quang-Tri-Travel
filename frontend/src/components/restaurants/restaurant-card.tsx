import { ArrowUpRight, Clock, MapPin, Phone, Star, Utensils } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { RestaurantImage } from "@/components/restaurants/restaurant-image";
import { formatPriceRange, formatRating } from "@/lib/format";
import type { RestaurantUiMetadata } from "@/lib/api/ui-metadata";
import { hasRating, usefulDescription, type RestaurantCard as RestaurantCardType } from "@/modules/catalog/shared";
import { areaName } from "@/modules/areas/shared";
import { tagLabel } from "@/i18n/tag-label";

type RestaurantCardProps = {
  restaurant: RestaurantCardType & Partial<RestaurantUiMetadata>;
};

export function RestaurantCard({ restaurant }: RestaurantCardProps) {
  const t = useTranslations("catalog.badge");
  const tCommon = useTranslations("common");
  const tEnums = useTranslations("enums");
  const locale = useLocale();
  const detailHref = { pathname: "/restaurants/[slug]" as const, params: { slug: restaurant.slug } };
  const typeLabel = tEnums(`restaurantType.${restaurant.type}`);
  const description = usefulDescription(restaurant.description);
  const price = formatPriceRange(restaurant, locale);
  const phone = restaurant.phone?.split(",")[0]?.trim();

  return (
    <article className="group grid gap-4 rounded-[28px] border border-line bg-surface-elevated/[0.88] p-4 shadow-panel transition duration-fast ease-app hover:shadow-lift motion-safe:hover:-translate-y-0.5 md:grid-cols-[172px_1fr]">
      <Link className="block" href={detailHref}>
        <RestaurantImage
          className="aspect-[4/3] rounded-app"
          restaurant={restaurant}
          sizes="(max-width: 768px) 100vw, 172px"
          subtitle={typeLabel}
        />
      </Link>

      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              className="inline-flex items-start gap-1 text-card-title text-content transition group-hover:text-brand-strong"
              href={detailHref}
            >
              {restaurant.name}
              <ArrowUpRight
                aria-hidden="true"
                className="mt-1 shrink-0 opacity-0 transition group-hover:opacity-100"
                size={16}
              />
            </Link>
            <p className="mt-1 flex items-center gap-1 text-sm text-content-muted">
              <MapPin aria-hidden="true" size={15} />
              {areaName(restaurant.area, locale)}
            </p>
          </div>
          {hasRating(restaurant) ? (
            <Badge variant="brand">
              <Star aria-hidden="true" size={15} fill="currentColor" />
              {formatRating(restaurant.ratingAverage, locale)}
            </Badge>
          ) : null}
        </div>

        {description ? (
          <p className="mt-3 line-clamp-2 text-sm leading-6 text-content-muted">{description}</p>
        ) : (
          <div className="mt-3 space-y-1 text-sm leading-6 text-content-muted">
            {restaurant.address ? <p className="line-clamp-1">{restaurant.address}</p> : null}
            {phone ? (
              <p className="flex items-center gap-1">
                <Phone aria-hidden="true" size={13} />
                {phone}
              </p>
            ) : null}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Badge>{typeLabel}</Badge>
          {price ? (
            <>
              <Badge variant="success">{price}</Badge>
              <Badge>
                <Clock aria-hidden="true" size={13} />
                {tCommon("minutes", { count: restaurant.averageMealMinutes })}
              </Badge>
            </>
          ) : null}
          {restaurant.isVegetarianFriendly ? <Badge variant="success">{t("vegetarian")}</Badge> : null}
          {restaurant.isSpicy ? <Badge variant="danger">{t("spicy")}</Badge> : null}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {restaurant.tags.slice(0, 5).map((tag) => (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-content-subtle" key={tag.name}>
              <Utensils aria-hidden="true" size={12} />
              {tagLabel(tEnums, tag.name)}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
