"use client";

import { BedDouble, LayoutDashboard, Map, Mountain, UtensilsCrossed } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import type { StaticPathname } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { key: "dashboard", href: "/admin", icon: LayoutDashboard },
  { key: "places", href: "/admin/places", icon: Mountain },
  { key: "restaurants", href: "/admin/restaurants", icon: UtensilsCrossed },
  { key: "stays", href: "/admin/stays", icon: BedDouble },
  { key: "areas", href: "/admin/areas", icon: Map }
] as const satisfies ReadonlyArray<{ key: string; href: StaticPathname; icon: unknown }>;

/** Tabs between the admin sections (dashboard and the content managers). */
export function AdminSectionNav() {
  const t = useTranslations("admin.content.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="flex flex-wrap gap-2">
      {SECTIONS.map(({ key, href, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition",
              active
                ? "bg-surface-inverse text-content-inverse"
                : "bg-surface-elevated/80 text-content-muted shadow-sm hover:text-content"
            )}
            href={href}
            key={key}
          >
            <Icon aria-hidden className="size-4" />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
