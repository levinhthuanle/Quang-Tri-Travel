import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { RestaurantCard } from "@/lib/api/types";
import { DISHES } from "@/modules/home";
import { NoonTable } from "./noon-table";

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
    places: (restaurantsByArea[dish.area] ?? [])
      .filter((r) => r.images.length > 0)
      .slice(0, 3)
      .map((r) => ({
        slug: r.slug,
        name: r.name,
        address: r.address,
        image: r.images[0] ?? null
      }))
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
        <NoonTable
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
