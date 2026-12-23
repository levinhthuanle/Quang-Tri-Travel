import { ArrowUpRight, Clock, MapPin, Star, Utensils } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { AppImage } from "@/components/common/app-image";
import { Badge } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { resolveRestaurantImage } from "@/modules/media/shared";
import { formatPriceRange, formatRating } from "@/lib/format";
import type { RestaurantUiMetadata } from "@/lib/api/ui-metadata";
import type { RestaurantCard as RestaurantCardType } from "@/modules/catalog/shared";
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
  const image = restaurant.images[0];
  const resolvedImage =
    restaurant.image ??
    resolveRestaurantImage({
      name: restaurant.name,
      imageAlt: image?.alt,
      imageUrl: image?.url,
      tags: restaurant.tags.map((tag) => tag.name)
    });

  return (
    <article className="group grid gap-4 rounded-[28px] border border-line bg-surface-elevated/[0.65] p-4 shadow-panel transition duration-fast ease-app hover:shadow-lift motion-safe:hover:-translate-y-0.5 md:grid-cols-[172px_1fr]">
      <Link className="block" href={detailHref}>
        <AppImage
          alt={resolvedImage.alt}
          className="aspect-[4/3] rounded-app"
          sizes="(max-width: 768px) 100vw, 172px"
          src={resolvedImage.src}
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
              <ArrowUpRight aria-hidden="true" className="mt-1 shrink-0 opacity-0 transition group-hover:opacity-100" size={16} />
            </Link>
            <p className="mt-1 flex items-center gap-1 text-sm text-content-muted">
              <MapPin aria-hidden="true" size={15} />
              {areaName(restaurant.area, locale)}
            </p>
          </div>
          <Badge variant="brand">
            <Star aria-hidden="true" size={15} fill="currentColor" />
            {formatRating(restaurant.ratingAverage, locale)}
          </Badge>
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-6 text-content-muted">{restaurant.description}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Badge>
            {tEnums(`restaurantType.${restaurant.type}`)}
          </Badge>
          {formatPriceRange(restaurant, locale) ? (
            <>
              <Badge variant="success">{formatPriceRange(restaurant, locale)}</Badge>
              <Badge>
                <Clock aria-hidden="true" size={13} />
                {tCommon("minutes", { count: restaurant.averageMealMinutes })}
              </Badge>
            </>
          ) : null}
          {restaurant.isVegetarianFriendly ? (
            <Badge variant="success">
              {t("vegetarian")}
            </Badge>
          ) : null}
          {restaurant.isSpicy ? (
            <Badge variant="danger">
              {t("spicy")}
            </Badge>
          ) : null}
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
