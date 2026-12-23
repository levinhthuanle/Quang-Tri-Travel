"use client";

import { CalendarDays, Heart, History, House, Landmark, MapPinned, Shield, Store } from "lucide-react";
import { useTranslations } from "next-intl";
import { BrandLogo } from "@/components/common/brand-logo";
import { brand } from "@/config/brand";
import { Link, usePathname } from "@/i18n/navigation";
import type { StaticPathname } from "@/i18n/routing";
import { cn } from "@/lib/utils";

type NavKey = "home" | "planTour" | "places" | "restaurants" | "map" | "tours" | "favorites" | "adminPanel" | "moderation";

type NavItem = { key: NavKey; href: StaticPathname; icon: typeof Shield };

const primaryNavItems: NavItem[] = [
  { key: "home", href: "/", icon: House },
  { key: "planTour", href: "/tour-generator", icon: CalendarDays },
  { key: "places", href: "/places", icon: Landmark },
  { key: "restaurants", href: "/restaurants", icon: Store },
  { key: "map", href: "/map", icon: MapPinned },
  { key: "tours", href: "/tours", icon: History },
  { key: "favorites", href: "/favorites", icon: Heart }
];

type AppNavigationProps = {
  /** "adminPanel" for ADMIN, "moderation" for MODERATOR. */
  adminKey?: "adminPanel" | "moderation";
  homeHref?: StaticPathname;
  showAdmin?: boolean;
  slogan?: string;
};

// Guest mode (spec 008): every item works without signing in, so there are no lock badges.

function adminItem(adminKey: NavKey): NavItem {
  return { key: adminKey, href: "/admin", icon: Shield };
}

export function DesktopSidebar({
  adminKey = "adminPanel",
  homeHref = "/",
  showAdmin = false,
  slogan
}: AppNavigationProps) {
  const t = useTranslations("nav");
  const navItems = showAdmin ? [...primaryNavItems, adminItem(adminKey)] : primaryNavItems;

  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 border-r border-white/55 bg-surface-elevated/[0.65] px-4 py-5 shadow-panel backdrop-blur-xl lg:flex lg:flex-col">
      <Link className="flex items-center gap-3 rounded-app px-2 py-2" href={homeHref}>
        <BrandLogo className="size-12" priority />
        <span>
          <span className="block text-xl font-bold text-content">{brand.name}</span>
          <span className="block text-xs text-content-muted">{slogan}</span>
        </span>
      </Link>

      <nav aria-label={t("mainNavigation")} className="mt-8 space-y-1">
        {navItems.map((item) => (
          <NavLink
            href={item.href}
            icon={item.icon}
            key={item.href}
            label={t(item.key)}
          />
        ))}
      </nav>
    </aside>
  );
}

export function MobileNavigation({
  adminKey = "adminPanel",
  showAdmin = false
}: Pick<AppNavigationProps, "adminKey" | "showAdmin">) {
  const t = useTranslations("nav");
  const mobileNavItems = showAdmin ? [...primaryNavItems.slice(0, 4), adminItem(adminKey)] : primaryNavItems.slice(0, 5);

  return (
    <nav
      aria-label={t("mobileNavigation")}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-sticky grid grid-cols-5 rounded-app border border-white/65 bg-surface-elevated/[0.65] p-1 shadow-overlay backdrop-blur-xl lg:hidden"
    >
      {mobileNavItems.map((item) => (
        <MobileNavLink
          href={item.href}
          icon={item.icon}
          key={item.href}
          label={t(item.key)}
        />
      ))}
    </nav>
  );
}

/** Highlights the item for the current internal route, including its sub-pages (e.g. /tours/[id]). */
function useIsActive(href: StaticPathname) {
  const pathname = usePathname();
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

type NavLinkProps = { href: StaticPathname; icon: NavItem["icon"]; label: string };

function NavLink({ href, icon: Icon, label }: NavLinkProps) {
  const isActive = useIsActive(href);
  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-app px-3 text-sm font-semibold transition-colors duration-fast ease-app focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20",
        isActive ? "bg-brand-soft text-brand-strong shadow-sm" : "text-content-muted hover:bg-surface-muted hover:text-content"
      )}
      href={href}
    >
      <Icon aria-hidden="true" size={18} />
      <span className="flex-1">{label}</span>
    </Link>
  );
}

function MobileNavLink({ href, icon: Icon, label }: NavLinkProps) {
  const isActive = useIsActive(href);
  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "grid min-h-14 place-items-center rounded-app-sm px-1 text-[11px] font-semibold transition-colors duration-fast ease-app focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20",
        isActive ? "bg-brand-soft text-brand-strong" : "text-content-muted"
      )}
      href={href}
    >
      <Icon aria-hidden="true" size={19} />
      <span className="mt-0.5 max-w-full truncate">{label}</span>
    </Link>
  );
}
