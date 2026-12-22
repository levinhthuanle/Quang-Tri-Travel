import { getLocale, getTranslations } from "next-intl/server";
import { Atlas } from "@/components/home/editorial/atlas";
import { Chronicle } from "@/components/home/editorial/chronicle";
import { Colophon } from "@/components/home/editorial/colophon";
import { FoldingScreen } from "@/components/home/editorial/folding-screen";
import { Hero } from "@/components/home/editorial/hero";
import { Journey } from "@/components/home/editorial/journey";
import { Land } from "@/components/home/editorial/land";
import { People } from "@/components/home/editorial/people";
import "@/components/home/editorial/lacquer.css";
import type { AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/modules/identity";
import { getAreaCards, getHeroArea, isShowingDemoData } from "@/modules/home";


/**
 * The homepage as one journey across Quảng Trị, from the mountains to the sea ("Sơn mài" redesign, 2026-12-14):
 * opening frame, 01 the land, 02 the eight regions, 03 memory, 04 people, 05 the atlas, 06 set out, closing frame.
 * Open to everyone (guest mode). All data comes from one GET /api/home call (memoized), plus the visitor's session.
 */
const CLOSING_SEAS = ["dong-hoi-nhat-le", "cua-viet-gio-linh", "vung-chua-dao-yen"];

export default async function HomePage() {
  const locale = (await getLocale()) as AppLocale;
  const [tNav, user, hero, areas, showDemoData] = await Promise.all([
    getTranslations("nav"),
    getCurrentUser(),
    getHeroArea(locale),
    getAreaCards(locale),
    isShowingDemoData()
  ]);
  const isSignedIn = Boolean(user && !user.isGuest);
  // The journey ends at the sea; never repeat the day's hero photograph.
  const closingArea = CLOSING_SEAS.map((slug) => areas.find((area) => area.slug === slug)).find(
    (area) => area && area.slug !== hero?.slug
  );

  return (
    <div className="lacquer min-h-screen">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-[var(--sm-ivory)] focus:px-4 focus:py-2 focus:text-[var(--sm-ink)]"
        href="#dai-dat"
      >
        {tNav("skipToContent")}
      </a>

      <Hero areas={areas} hero={hero} isSignedIn={isSignedIn} showProfile={Boolean(user)} />

      <main id="main-content">
        <Land caveArea={areas.find((area) => area.slug === "phong-nha-ke-bang")} />
        <FoldingScreen areas={areas} />
        <Chronicle areas={areas} />
        <People />
        <Atlas areas={areas} />
        <Journey />
      </main>

      <Colophon
        closing={closingArea ? { src: closingArea.image.src, credit: closingArea.image.credit } : null}
        showDemoNote={showDemoData}
      />
    </div>
  );
}
