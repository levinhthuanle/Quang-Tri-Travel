import { PriceRange, RestaurantType } from "@/lib/domain";
import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button, Input, Select } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatRating } from "@/lib/format";

type RestaurantFiltersProps = {
  areas: Array<{ slug: string; displayName: string }>;
  defaults: {
    q?: string;
    area?: string;
    type?: string;
    priceRange?: string;
    vegetarian?: string;
    spicy?: string;
    minRating?: string;
  };
  /** Price and rating filters only make sense once restaurants have prices / reviews. */
  showPriceAndRating?: boolean;
};

export function RestaurantFilters({ areas, defaults, showPriceAndRating = true }: RestaurantFiltersProps) {
  const t = useTranslations("catalog.filters");
  const tEnums = useTranslations("enums");
  const locale = useLocale();

  return (
    <form className="rounded-[28px] bg-surface-elevated/[0.65] p-4 shadow-panel">
      <div className={`grid gap-3 md:grid-cols-2 ${showPriceAndRating ? "xl:grid-cols-7" : "xl:grid-cols-5"}`}>
        <label className="md:col-span-2 xl:col-span-2">
          <span className="text-xs font-bold uppercase text-content-subtle">{t("search")}</span>
          <div className="mt-2 flex items-center gap-2 rounded-app border border-line bg-surface-elevated px-3">
            <Search size={17} className="text-content-subtle" />
            <Input
              className="min-w-0 flex-1 border-0 bg-transparent px-0 py-3 text-sm shadow-none focus:border-transparent focus:ring-0"
              defaultValue={defaults.q}
              name="q"
              placeholder={t("searchPlaceholder")}
            />
          </div>
        </label>

        <label>
          <span className="text-xs font-bold uppercase text-content-subtle">{t("area")}</span>
          <Select className="mt-2" defaultValue={defaults.area} name="area">
            <option value="">{t("allAreas")}</option>
            {areas.map((area) => (
              <option key={area.slug} value={area.slug}>
                {area.displayName}
              </option>
            ))}
          </Select>
        </label>

        <label>
          <span className="text-xs font-bold uppercase text-content-subtle">{t("type")}</span>
          <Select className="mt-2" defaultValue={defaults.type} name="type">
            <option value="">{t("allTypes")}</option>
            {Object.values(RestaurantType).map((type) => (
              <option key={type} value={type}>
                {tEnums(`restaurantType.${type}`)}
              </option>
            ))}
          </Select>
        </label>

        {showPriceAndRating ? (
          <>
            <label>
              <span className="text-xs font-bold uppercase text-content-subtle">{t("price")}</span>
              <Select className="mt-2" defaultValue={defaults.priceRange} name="priceRange">
                <option value="">{t("allPrices")}</option>
                {Object.values(PriceRange).map((range) => (
                  <option key={range} value={range}>
                    {tEnums(`priceRange.${range}`)}
                  </option>
                ))}
              </Select>
            </label>

            <label>
              <span className="text-xs font-bold uppercase text-content-subtle">{t("rating")}</span>
              <Select className="mt-2" defaultValue={defaults.minRating} name="minRating">
                <option value="">{t("anyRating")}</option>
                <option value="4">{t("minRating", { value: formatRating(4, locale) })}</option>
                <option value="4.5">{t("minRating", { value: formatRating(4.5, locale) })}</option>
              </Select>
            </label>
          </>
        ) : null}

        <div className="flex items-end">
          <Button fullWidth type="submit">
            {t("apply")}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <Link className="text-sm font-bold text-brand-strong" href="/restaurants">
          {t("clear")}
        </Link>
      </div>
    </form>
  );
}
