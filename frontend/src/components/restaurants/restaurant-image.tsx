import { AppImage } from "@/components/common/app-image";
import { cn } from "@/lib/utils";
import { resolveRestaurantPhoto } from "@/modules/media/shared";

type RestaurantImageProps = {
  restaurant: {
    name: string;
    isDemo?: boolean | null;
    images?: ReadonlyArray<{ url: string; alt: string }> | null;
    tags?: ReadonlyArray<{ name: string }> | null;
  };
  /** Small line under the name on the tile, e.g. the localized restaurant type. */
  subtitle?: string;
  /** Sizing/shape classes shared by the photo and the tile (aspect ratio, height, radius). */
  className?: string;
  imageClassName?: string;
  sizes?: string;
  priority?: boolean;
  /** Tile text size: `sm` for thumbnails (map list), `md` for cards, `lg` for the detail hero. */
  tileSize?: "sm" | "md" | "lg";
};

const tileText = {
  sm: { name: "text-xs leading-4 line-clamp-3", subtitle: "hidden" },
  md: { name: "text-lg leading-6 line-clamp-3", subtitle: "text-xs" },
  lg: { name: "text-2xl leading-8 line-clamp-3", subtitle: "text-sm" }
} as const;

/**
 * A restaurant's own photo (or menu photo), or — for real places without one — a typographic name tile instead of a
 * stock dish photo that would misrepresent the place. The tile is decorative (`aria-hidden`); the name is in the card.
 */
export function RestaurantImage({
  restaurant,
  subtitle,
  className,
  imageClassName,
  sizes,
  priority,
  tileSize = "md"
}: RestaurantImageProps) {
  const first = restaurant.images?.[0];
  const photo = resolveRestaurantPhoto({
    name: restaurant.name,
    isDemo: restaurant.isDemo,
    imageUrl: first?.url,
    imageAlt: first?.alt,
    tags: restaurant.tags?.map((tag) => tag.name)
  });
  const text = tileText[tileSize];
  const tile = (
    <div
      aria-hidden="true"
      className={cn(
        "relative grid place-items-center overflow-hidden rounded-app bg-gradient-to-br from-brand-soft to-surface-muted p-3 text-center",
        className
      )}
    >
      <div className="min-w-0">
        <p className={cn("font-bold text-brand-strong", text.name)}>{restaurant.name}</p>
        {subtitle ? (
          <p className={cn("mt-1 font-semibold uppercase tracking-wide text-content-subtle", text.subtitle)}>
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );

  if (!photo) return tile;
  return (
    <AppImage
      alt={photo.alt}
      className={className}
      fallback={tile}
      imageClassName={imageClassName}
      priority={priority}
      sizes={sizes}
      src={photo.src}
    />
  );
}
