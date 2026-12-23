import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { RestaurantCard } from "@/lib/api/types";
import { DISHES } from "@/modules/home";
import { NoonMenu } from "./noon-menu";

/** 11:30 · What to eat. Dishes of the province, each opening real places to eat in its area. */
export async function Noon({ restaurantsByArea }: { restaurantsByArea: Record<string, RestaurantCard[]> }) {
  const t = await getTranslations("home.noon");
  const dishes = DISHES.map((dish) => ({
    key: dish.key,
    name: t(`dishes.${dish.key}.name`),
    from: t(`dishes.${dish.key}.from`),
    line: t(`dishes.${dish.key}.line`),
    area: dish.area,
    q: "q" in dish ? dish.q : undefined,
    places: pickPlaces(dish.match, restaurantsByArea[dish.area] ?? [], Object.values(restaurantsByArea).flat()).map(
      (r) => ({
        slug: r.slug,
        name: r.name,
        address: r.address,
        image: r.images[0] ?? null
      })
    )
  }));

  return (
    <section
      aria-labelledby="noon-title"
      className="day-noon px-[var(--d-gutter)] py-20 md:py-28"
      data-hour="noon"
      id="trua"
    >
      <div data-reveal>
        <p className="flex items-end gap-4">
          <span className="sr-only">{`${t("time")}, ${t("label")}`}</span>
          <span aria-hidden="true" className="d-hour text-[clamp(5.5rem,19vw,16rem)]">
            {t("time")}
          </span>
          <span aria-hidden="true" className="mb-[0.6em] text-sm font-semibold">
            {t("label")}
          </span>
        </p>
        <h2 className="d-title mt-6 max-w-[16ch] text-[clamp(2.5rem,6vw,5.25rem)]" id="noon-title">
          {t("title")}
        </h2>
        <p className="mt-4 max-w-[52ch] text-lg leading-8 text-[var(--d-ink-soft)]">{t("lead")}</p>
      </div>
      <div className="mt-12">
        <NoonMenu
          dishes={dishes}
          labels={{
            see: t("see"),
            real: t("realTitle"),
            realLead: t("realLead")
          }}
        />
      </div>
      <Link
        className="mt-10 inline-block text-sm font-semibold text-[var(--d-sea)] underline underline-offset-4"
        href="/restaurants"
      >
        {t("allPlaces")}
      </Link>
    </section>
  );
}

/** Places whose name mentions the dish first (from any area, with or without a photo), then other places of the
 * dish's area that have a photo. */
function pickPlaces(match: readonly string[], inArea: RestaurantCard[], all: RestaurantCard[]) {
  const coffee = match.includes("cà phê");
  // A café is a place for coffee, not for a dish.
  const fits = (r: RestaurantCard) => coffee || r.type !== "CAFE";
  const named = (r: RestaurantCard) => fits(r) && match.some((word) => r.name.toLocaleLowerCase("vi").includes(word));
  const withPhoto = (r: RestaurantCard) => fits(r) && r.images.length > 0;
  const seen = new Set<string>();
  // Same area first: a Khe Sanh coffee should come from Khe Sanh before a café in Đông Hà.
  return [...inArea.filter(named), ...all.filter(named), ...inArea]
    .filter((r) => (named(r) || withPhoto(r)) && !seen.has(r.slug) && seen.add(r.slug))
    .slice(0, 3);
}
