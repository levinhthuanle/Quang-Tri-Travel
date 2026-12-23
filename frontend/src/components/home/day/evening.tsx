import { getLocale, getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import type { StayCard } from "@/lib/api/types";
import { areaName } from "@/modules/areas/shared";
import { StayPicker, type StayView } from "./stay-picker";

const KIND_ORDER: StayView["kind"][] = ["homestay", "resort", "guesthouse", "hotel"];

/** Infer the kind of stay from its name (the data has no type yet). */
function kindOf(name: string): StayView["kind"] {
  const n = name.toLocaleLowerCase("vi");
  if (/homestay|homstay|farm|bungalow|residence/.test(n)) return "homestay";
  if (n.includes("resort")) return "resort";
  if (/nhà nghỉ|nhà khách|hostel/.test(n)) return "guesthouse";
  return "hotel";
}

/** 19:30 · Where to stay. Real homestays, guest houses and hotels; homestays first. */
export async function Evening({ stays }: { stays: StayCard[] }) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("home.evening");
  if (stays.length === 0) return null;

  const views: StayView[] = stays
    .map((stay) => ({
      slug: stay.slug,
      name: stay.name,
      address: stay.address,
      area: stay.area.slug,
      areaName: areaName(stay.area, locale),
      kind: kindOf(stay.name),
      phone: stay.phones[0] ?? null,
      dining: stay.services.includes("dining"),
      image: stay.image,
      mapsUrl: googleMapsUrl(stay)
    }))
    // Places with a photo first, then homestays before resorts, guest houses and hotels.
    .sort((a, b) => Number(!a.image) - Number(!b.image) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const areas = [...new Map(views.map((v) => [v.area, v.areaName])).entries()].map(([slug, name]) => ({ slug, name }));

  return (
    <section
      aria-labelledby="evening-title"
      className="day-evening px-[var(--d-gutter)] py-20 md:py-28"
      data-hour="evening"
      id="toi"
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
        <h2 className="d-title mt-6 max-w-[16ch] text-[clamp(2.5rem,6vw,5.25rem)]" id="evening-title">
          {t("title")}
        </h2>
        <p className="mt-4 max-w-[52ch] text-lg leading-8 text-white/85">{t("lead")}</p>
        <p className="mt-2 text-sm text-white/60">{t("count", { count: views.length })}</p>
      </div>
      <div className="mt-10">
        <StayPicker
          areas={areas}
          labels={{
            all: t("all"),
            filter: t("filter"),
            kinds: {
              homestay: t("kinds.homestay"),
              resort: t("kinds.resort"),
              guesthouse: t("kinds.guesthouse"),
              hotel: t("kinds.hotel")
            },
            dining: t("dining"),
            call: t("call", { phone: "{phone}" }),
            callShort: t("callShort"),
            noPhone: t("noPhone"),
            more: t("more"),
            less: t("less"),
            maps: t("maps"),
            mapsShort: t("mapsShort"),
            mapsLabel: t("mapsLabel", { name: "{name}" })
          }}
          stays={views}
        />
      </div>
    </section>
  );
}

/** Google Maps at the exact coordinates of the record (names alone are often too generic); name + address otherwise. */
function googleMapsUrl(stay: StayCard) {
  const query =
    stay.latitude != null && stay.longitude != null
      ? `${stay.latitude},${stay.longitude}`
      : [stay.name, stay.address, "Quảng Trị"].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
