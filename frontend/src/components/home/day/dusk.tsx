import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { AreaSummary, PlaceCard, RestaurantCard } from "@/lib/api/types";
import { areaName } from "@/modules/areas/shared";
import { TRIP_DAYS } from "@/modules/home";
import { TripPicker, type TripDay, type TripStop } from "./trip-picker";

/** 17:30 · Plan. Sample trips of 1–3 days built from real places and real places to eat. */
export async function Dusk({
  places,
  restaurantsByArea,
  areas
}: {
  places: Map<string, PlaceCard>;
  restaurantsByArea: Record<string, RestaurantCard[]>;
  areas: Map<string, AreaSummary>;
}) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("home.dusk");

  const days: TripDay[] = TRIP_DAYS.map((day, index) => {
    const lunch = (restaurantsByArea[day.area] ?? []).find((r) => r.type !== "CAFE" && r.images.length > 0);
    const area = areas.get(day.area);
    return {
      title: t(`dayTitles.${day.key}`),
      label: t("day", { n: index + 1 }),
      stops: (
        day.stops as ReadonlyArray<{
          time: string;
          place?: string;
          meal?: true;
        }>
      ).flatMap((stop): TripStop[] => {
        if (stop.meal) {
          return [
            lunch
              ? {
                  time: stop.time,
                  kind: "meal" as const,
                  name: t("mealAt", { name: lunch.name }),
                  image: lunch.images[0] ?? null,
                  href: {
                    pathname: "/restaurants/[slug]" as const,
                    params: { slug: lunch.slug }
                  }
                }
              : {
                  time: stop.time,
                  kind: "meal" as const,
                  name: t("mealNear", {
                    area: area ? areaName(area, locale) : ""
                  }),
                  image: null,
                  href: null
                }
          ];
        }
        const place = stop.place ? places.get(stop.place) : undefined;
        if (!place) return [];
        return [
          {
            time: stop.time,
            kind: "place" as const,
            name: place.nameVi,
            image: place.image,
            href: {
              pathname: "/places/[slug]" as const,
              params: { slug: place.slug }
            }
          }
        ];
      })
    };
  });

  return (
    <section
      aria-labelledby="dusk-title"
      className="day-dusk relative isolate overflow-hidden px-[var(--d-gutter)] py-20 md:py-28"
      data-hour="dusk"
      id="chieu"
    >
      {/* The sunset itself, under the dusk sky: present but quiet, so the trip stays readable. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <Image
          alt=""
          className="object-cover opacity-25 mix-blend-multiply"
          fill
          quality={60}
          sizes="100vw"
          src="/images/day/dusk-cu-vo.jpg"
        />
      </div>
      <div className="max-w-5xl" data-reveal>
        <p className="flex items-end gap-4">
          <span className="sr-only">{`${t("time")}, ${t("label")}`}</span>
          <span aria-hidden="true" className="d-hour text-[clamp(5.5rem,19vw,16rem)]">
            {t("time")}
          </span>
          <span aria-hidden="true" className="mb-[0.6em] text-sm font-semibold">
            {t("label")}
          </span>
        </p>
        <h2 className="d-title mt-6 max-w-[16ch] text-[clamp(2.5rem,6vw,5.25rem)]" id="dusk-title">
          {t("title")}
        </h2>
        <p className="mt-4 max-w-[48ch] text-lg leading-8 text-white/90">{t("lead")}</p>
      </div>
      <div className="mt-10 max-w-5xl">
        <TripPicker
          days={days}
          labels={{
            group: t("title"),
            choices: days.map((_, i) => t("days", { count: i + 1 }))
          }}
        />
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          className="inline-flex min-h-12 items-center rounded-full bg-white px-6 text-sm font-semibold text-[var(--d-ink)]"
          href="/tour-generator"
        >
          {t("plan")}
        </Link>
        <Link
          className="inline-flex min-h-12 items-center rounded-full border border-white/60 px-6 text-sm font-semibold"
          href="/map"
        >
          {t("map")}
        </Link>
      </div>
      <p className="mt-8 text-[11px] text-white/70">{t("photo")}</p>
    </section>
  );
}
