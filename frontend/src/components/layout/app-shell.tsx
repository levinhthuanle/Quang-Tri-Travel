import { Menu } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/common/brand-logo";
import { UserAvatar } from "@/components/common/user-avatar";
import { AppBackground } from "@/components/layout/app-background";
import { DesktopSidebar, MobileNavigation } from "@/components/layout/app-navigation";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { brand } from "@/config/brand";
import { ClientMessages, type ExtraClientNamespace } from "@/i18n/client-messages";
import { Link } from "@/i18n/navigation";
import type { AppLocale, StaticPathname } from "@/i18n/routing";
import { getCurrentUser } from "@/modules/identity";
import { SiteFooter } from "@/components/layout/site-footer";
import { cn } from "@/lib/utils";

type AppShellProps = {
  children: ReactNode;
  className?: string;
  /** Extra message namespaces needed by client components on this page (see src/i18n/client-messages.tsx). */
  clientNamespaces?: readonly ExtraClientNamespace[];
};

type MenuLink = { key: "home" | "planTour" | "places" | "restaurants" | "map" | "savedTours" | "favorites" | "adminPanel" | "moderation"; href: StaticPathname };

const baseMobileMenuLinks: MenuLink[] = [
  { key: "home", href: "/" },
  { key: "planTour", href: "/tour-generator" },
  { key: "places", href: "/places" },
  { key: "restaurants", href: "/restaurants" },
  { key: "map", href: "/map" },
  { key: "savedTours", href: "/tours" },
  { key: "favorites", href: "/favorites" }
];

export async function AppShell({ children, className, clientNamespaces = [] }: AppShellProps) {
  const [user, t, locale] = await Promise.all([getCurrentUser(), getTranslations("nav"), getLocale()]);
  // Guest mode: everyone has a session; "signed in" means a real account (locale is then saved to the profile).
  const isSignedIn = Boolean(user && !user.isGuest);
  const showAdmin = user?.role === "ADMIN" || user?.role === "MODERATOR";
  const adminKey = user?.role === "MODERATOR" ? "moderation" : "adminPanel";
  const homeHref: StaticPathname = "/"; // the public dashboard, for everyone (spec 001 FR-022)
  const slogan = brand.slogan[locale as AppLocale];

  return (
    <div className="relative isolate min-h-screen bg-canvas text-content">
      <AppBackground />
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-app focus:bg-surface-inverse focus:px-4 focus:py-2 focus:text-content-inverse"
        href="#main-content"
      >
        {t("skipToContent")}
      </a>

      <div className="relative z-10 lg:flex">
        <DesktopSidebar adminKey={adminKey} homeHref={homeHref} showAdmin={showAdmin} slogan={slogan} />
        <div className="min-w-0 flex-1">
          <TopBar
            adminKey={adminKey}
            avatarUrl={user?.avatarUrl}
            homeHref={homeHref}
            isSignedIn={isSignedIn}
            labels={{
              brand: brand.name,
              explore: t("explore"),
              create: t("create"),
              openProfile: t("openProfile"),
              openMenu: t("openMenu"),
              allMobileNavigation: t("allMobileNavigation"),
              links: Object.fromEntries(
                ([...baseMobileMenuLinks.map((link) => link.key), adminKey] as MenuLink["key"][]).map((key) => [key, t(key)])
              )
            }}
            showAdmin={showAdmin}
            userName={user?.fullName}
          />
          <main
            className={cn(
              "px-4 pb-10 pt-4 md:px-6 lg:px-8",
              "lg:pt-8",
              className
            )}
            id="main-content"
          >
            {clientNamespaces.length > 0 ? <ClientMessages extra={clientNamespaces}>{children}</ClientMessages> : children}
          </main>
          <SiteFooter className="mb-[calc(11.5rem+env(safe-area-inset-bottom))] sm:mb-[calc(6.5rem+env(safe-area-inset-bottom))] md:mb-0" />
        </div>
      </div>

      <div className="fixed right-6 top-5 z-sticky hidden lg:block">
        <LanguageSwitcher isSignedIn={isSignedIn} />
      </div>
      <MobileNavigation adminKey={adminKey} showAdmin={showAdmin} />
    </div>
  );
}

export function PageContainer({
  children,
  className,
  size = "7xl"
}: {
  children: ReactNode;
  className?: string;
  size?: "5xl" | "6xl" | "7xl";
}) {
  const maxWidth = {
    "5xl": "max-w-5xl",
    "6xl": "max-w-6xl",
    "7xl": "max-w-7xl"
  }[size];

  return <section className={cn("mx-auto space-y-5", maxWidth, className)}>{children}</section>;
}

type TopBarLabels = {
  brand: string;
  explore: string;
  create: string;
  openProfile: string;
  openMenu: string;
  allMobileNavigation: string;
  links: Record<string, string>;
};

function TopBar({
  adminKey,
  avatarUrl,
  homeHref,
  isSignedIn,
  labels,
  showAdmin,
  userName
}: {
  adminKey: "adminPanel" | "moderation";
  avatarUrl?: string | null;
  homeHref: StaticPathname;
  isSignedIn: boolean;
  labels: TopBarLabels;
  showAdmin: boolean;
  userName?: string;
}) {
  return (
    <header className="sticky top-0 z-sticky border-b border-white/50 bg-canvas/82 px-4 py-3 backdrop-blur-xl md:px-6 lg:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <Link aria-label={labels.brand} className="flex min-w-0 items-center gap-2 rounded-app px-1 py-1 lg:hidden" href={homeHref}>
          <BrandLogo className="size-10" priority />
          <span className="truncate font-bold">{labels.brand}</span>
        </Link>

        <div className="ml-auto flex min-w-0 items-center gap-2">
          <LanguageSwitcher className="hidden sm:inline-flex" isSignedIn={isSignedIn} />
          {userName ? (
            <Link
              aria-label={labels.openProfile}
              className="grid size-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20"
              href="/profile"
              title={userName}
            >
              <UserAvatar name={userName} size="sm" src={avatarUrl} />
            </Link>
          ) : null}
          <Link
            className="rounded-app border border-line bg-surface-elevated px-3 py-2 text-sm font-semibold text-content transition hover:border-brand hover:text-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20"
            href="/restaurants"
          >
            {labels.explore}
          </Link>
          <Link
            className="hidden rounded-app bg-surface-inverse px-3 py-2 text-sm font-semibold text-content-inverse transition hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20 xs:inline-flex"
            href="/tour-generator"
          >
            {labels.create}
          </Link>
          <MobileMoreMenu adminKey={adminKey} isSignedIn={isSignedIn} labels={labels} showAdmin={showAdmin} />
        </div>
      </div>
    </header>
  );
}

function MobileMoreMenu({
  adminKey,
  isSignedIn,
  labels,
  showAdmin
}: {
  adminKey: "adminPanel" | "moderation";
  isSignedIn: boolean;
  labels: TopBarLabels;
  showAdmin: boolean;
}) {
  const mobileMenuLinks: MenuLink[] = showAdmin
    ? [...baseMobileMenuLinks, { key: adminKey, href: "/admin" }]
    : baseMobileMenuLinks;

  return (
    <details className="group relative lg:hidden">
      <summary
        aria-label={labels.openMenu}
        className="grid size-11 cursor-pointer list-none place-items-center rounded-app border border-line bg-surface-elevated text-content transition hover:border-brand hover:text-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20 [&::-webkit-details-marker]:hidden"
      >
        <Menu aria-hidden="true" size={20} />
      </summary>
      <div className="absolute right-0 top-[calc(100%+0.5rem)] w-[min(18rem,calc(100vw-2rem))] rounded-app border border-line bg-surface-elevated p-2 shadow-overlay">
        <nav aria-label={labels.allMobileNavigation} className="grid gap-1">
          {mobileMenuLinks.map((item) => (
            <Link
              className="rounded-app px-3 py-2 text-sm font-semibold text-content-muted transition hover:bg-surface-muted hover:text-content focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20"
              href={item.href}
              key={item.href}
            >
              {labels.links[item.key]}
            </Link>
          ))}
        </nav>
        <LanguageSwitcher className="mt-2 w-full justify-center sm:hidden" isSignedIn={isSignedIn} />
      </div>
    </details>
  );
}
