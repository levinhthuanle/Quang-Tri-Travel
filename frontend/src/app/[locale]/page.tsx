import { getLocale, getTranslations } from "next-intl/server";
import { preload } from "react-dom";
import type { AppLocale } from "@/i18n/routing";
import { Dawn } from "@/components/home/day/dawn";
import { DayMotion } from "@/components/home/day/day-motion";
import { Dusk } from "@/components/home/day/dusk";
import { Evening } from "@/components/home/day/evening";
import { Late } from "@/components/home/day/late";
import { HeroLoader } from "@/components/home/day/hero-loader";
import { HomeTopBar } from "@/components/home/day/home-top-bar";
import { Night } from "@/components/home/day/night";
import { Noon } from "@/components/home/day/noon";
import "@/components/home/day/day.css";
import { displaySans } from "@/components/home/day/fonts";
import { brand } from "@/config/brand";
import { backend } from "@/lib/api/backend";
import type { AreaSummary, RestaurantCard } from "@/lib/api/types";
import { getCurrentUser } from "@/modules/identity";
import { isShowingDemoData } from "@/modules/home";
import { DAWN_ROUTE, DISHES, TRIP_DAYS } from "@/modules/home";

/**
 * The homepage as one day in Quảng Trị (redesign 2026-12-23): 06:00 where to go, 11:30 what to eat, 17:30 plan the
 * trip, 19:30 where to stay, 21:00 close. Real data only for places and places to eat (GET /api/places, /api/restaurants).
 */
const HERO_SRCSET =
  "/images/day/dawn-hero-1280.jpg 1280w, /images/day/dawn-hero-2048.jpg 2048w, /images/day/dawn-hero-original.jpg 6127w";

export default async function HomePage() {
  // Start the hero download with the HTML, before the image tag is parsed.
  preload("/images/day/dawn-hero-original.jpg", {
    as: "image",
    imageSrcSet: HERO_SRCSET,
    imageSizes: "100vw",
    fetchPriority: "high"
  });
  const locale = (await getLocale()) as AppLocale;
  const foodAreas = [...new Set<string>([...DISHES.map((d) => d.area), ...TRIP_DAYS.map((d) => d.area)])];
  const [tNav, tAppNav, tDawn, user, places, stays, showDemoData, ...menus] = await Promise.all([
    getTranslations("home.nav"),
    getTranslations("nav"),
    getTranslations("home.dawn"),
    getCurrentUser(),
    backend.places.list(),
    backend.stays(),
    isShowingDemoData(),
    ...foodAreas.map((area) => backend.restaurants.list({ area, limit: 48 }))
  ]);

  // Real places to eat first: the demo restaurants are fictional and only fill the trip planner for now.
  const restaurantsByArea: Record<string, RestaurantCard[]> = Object.fromEntries(
    foodAreas.map((area, i) => [area, menus[i].items.filter((r) => !r.isDemo)])
  );
  const bySlug = new Map(places.map((place) => [place.slug, place]));
  const areas = new Map<string, AreaSummary>(places.map((place) => [place.area.slug, place.area]));
  const dawnPlaces = DAWN_ROUTE.flatMap((slug) => {
    const place = bySlug.get(slug);
    return place?.image ? [place] : [];
  });

  return (
    <div className={displaySans.variable}>
      <DayMotion>
        <HeroLoader brand={brand.name} label={tDawn("loading")} slogan={brand.slogan[locale]} />
        <HomeTopBar
          isSignedIn={Boolean(user && !user.isGuest)}
          labels={{
            brand: brand.name,
            home: tNav("home"),
            nav: tAppNav("mainNavigation"),
            menu: tAppNav("openMenu"),
            close: tNav("closeMenu"),
            sections: [
              { href: "#sang", label: tNav("dawn") },
              { href: "#trua", label: tNav("noon") },
              { href: "#chieu", label: tNav("dusk") },
              { href: "#toi", label: tNav("evening") },
              { href: "#tro-ly", label: tNav("late") }
            ],
            pages: [
              { href: "/places", label: tAppNav("places") },
              { href: "/restaurants", label: tAppNav("restaurants") },
              { href: "/map", label: tAppNav("map") },
              { href: "/tour-generator", label: tAppNav("planTour") },
              { href: "/tours", label: tAppNav("tours") },
              { href: "/favorites", label: tAppNav("favorites") }
            ]
          }}
        />
        <Dawn places={dawnPlaces} />
        <main id="main-content">
          <Noon restaurantsByArea={restaurantsByArea} />
          <Dusk areas={areas} places={bySlug} restaurantsByArea={restaurantsByArea} />
          <Evening stays={stays} />
          <Late />
        </main>
        <Night showDemoNote={showDemoData} />
      </DayMotion>
    </div>
  );
}
