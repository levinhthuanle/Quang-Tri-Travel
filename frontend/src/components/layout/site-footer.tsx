import { getLocale, getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/common/brand-logo";
import { brand } from "@/config/brand";
import { Link, getPathname } from "@/i18n/navigation";
import type { AppLocale, StaticPathname } from "@/i18n/routing";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";
import { cn } from "@/lib/utils";

type Tone = "light" | "dark";

const TONES: Record<Tone, { root: string; muted: string; heading: string; link: string; rule: string }> = {
  light: {
    root: "border-t border-line bg-surface-elevated/[0.65] text-content",
    muted: "text-content-muted",
    heading: "text-content-subtle",
    link: "text-content hover:text-brand-strong",
    rule: "border-line"
  },
  dark: {
    root: "text-white",
    muted: "text-white/65",
    heading: "text-white/50",
    link: "text-white/90 hover:text-white",
    rule: "border-white/15"
  }
};

/**
 * Site-wide footer: brand, explore, areas (links to the filtered places page), your things, contact, legal.
 * Contact channels come from brand.contact; empty ones show a "coming soon" placeholder rather than a dead link.
 */
export async function SiteFooter({ tone = "light", className }: { tone?: Tone; className?: string }) {
  const [locale, t, areas] = await Promise.all([
    getLocale() as Promise<AppLocale>,
    getTranslations("legal.footer"),
    backend.areas().catch(() => [])
  ]);
  const c = TONES[tone];
  const areaLinks = areas
    .filter((a) => (a.catalogCounts?.places ?? 1) > 0)
    .map((a) => ({ slug: a.slug, name: areaName(a, locale) }));
  const contact = brand.contact;
  const reportHref = contact.reportUrl || (contact.email ? `mailto:${contact.email}` : "");
  const pending = <span className={c.muted}>{t("pending")}</span>;

  const explore: Array<{ href: StaticPathname; label: string }> = [
    { href: "/places", label: t("places") },
    { href: "/restaurants", label: t("restaurants") },
    { href: "/map", label: t("map") },
    { href: "/tour-generator", label: t("planner") }
  ];
  const yours: Array<{ href: StaticPathname; label: string }> = [
    { href: "/tours", label: t("trips") },
    { href: "/favorites", label: t("favorites") }
  ];

  return (
    <footer aria-label={t("label")} className={cn(c.root, className)}>
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.2fr_1fr_1.3fr] lg:px-8">
        <div>
          <Link className="inline-flex items-center gap-3" href="/">
            <BrandLogo className="size-11" />
            <span>
              <span className="block text-lg font-bold">{brand.name}</span>
              <span className={cn("block text-sm", c.muted)}>{brand.slogan[locale]}</span>
            </span>
          </Link>
          <p className={cn("mt-4 max-w-xs text-sm leading-6", c.muted)}>{t("about")}</p>
        </div>

        <FooterColumn heading={t("explore")} headingClass={c.heading}>
          {explore.map((item) => (
            <li key={item.href}>
              <Link className={c.link} href={item.href}>
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <a className={c.link} href={`${getPathname({ href: "/", locale })}#chieu`}>
              {t("samples")}
            </a>
          </li>
        </FooterColumn>

        <FooterColumn heading={t("areas")} headingClass={c.heading}>
          {areaLinks.map((area) => (
            <li key={area.slug}>
              <Link className={c.link} href={{ pathname: "/places", query: { area: area.slug } }}>
                {area.name}
              </Link>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn heading={t("yours")} headingClass={c.heading}>
          {yours.map((item) => (
            <li key={item.href}>
              <Link className={c.link} href={item.href}>
                {item.label}
              </Link>
            </li>
          ))}
        </FooterColumn>

        <div>
          <h2 className={cn("text-xs font-bold uppercase tracking-[0.12em]", c.heading)}>{t("contact")}</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <ContactRow label={t("email")} muted={c.muted}>
              {contact.email ? (
                <a className={c.link} href={`mailto:${contact.email}`}>
                  {contact.email}
                </a>
              ) : (
                pending
              )}
            </ContactRow>
            <ContactRow label={t("phone")} muted={c.muted}>
              {contact.phone || contact.zalo ? (
                <a className={c.link} href={`tel:${(contact.phone || contact.zalo).replace(/\s/g, "")}`}>
                  {contact.phone || contact.zalo}
                </a>
              ) : (
                pending
              )}
            </ContactRow>
            <ContactRow label={t("social")} muted={c.muted}>
              {contact.social.length > 0 ? (
                <span className="flex flex-wrap gap-x-3">
                  {contact.social.map((s) => (
                    <a className={c.link} href={s.url} key={s.url} rel="noreferrer" target="_blank">
                      {s.name}
                    </a>
                  ))}
                </span>
              ) : (
                pending
              )}
            </ContactRow>
          </dl>
          <p className={cn("mt-4 text-sm leading-6", c.muted)}>
            {reportHref ? (
              <a className={cn("font-semibold underline underline-offset-4", c.link)} href={reportHref}>
                {t("report")}
              </a>
            ) : (
              <span className="font-semibold">{t("report")}</span>
            )}
            {": "}
            {t("reportHint")}
          </p>
        </div>
      </div>

      <div className={cn("border-t", c.rule)}>
        <div
          className={cn(
            "mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs md:flex-row md:items-center md:justify-between lg:px-8",
            c.muted
          )}
        >
          <p>{t("copyright", { year: new Date().getFullYear(), brand: brand.name })}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li>
              <Link className={c.link} href="/privacy">
                {t("privacy")}
              </Link>
            </li>
            <li>
              <Link className={c.link} href="/terms">
                {t("terms")}
              </Link>
            </li>
            <li>
              <Link className={c.link} href="/photo-credits">
                {t("credits")}
              </Link>
            </li>
            <li>
              <a className={c.link} href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">
                {t("osm")}
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  heading,
  headingClass,
  children
}: {
  heading: string;
  headingClass: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className={cn("text-xs font-bold uppercase tracking-[0.12em]", headingClass)}>{heading}</h2>
      <ul className="mt-4 space-y-2 text-sm">{children}</ul>
    </div>
  );
}

function ContactRow({ label, muted, children }: { label: string; muted: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={cn("text-xs", muted)}>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
