"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/common/brand-logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Link } from "@/i18n/navigation";
import type { StaticPathname } from "@/i18n/routing";
import { cn } from "@/lib/utils";

type Labels = {
  brand: string;
  home: string;
  nav: string;
  menu: string;
  close: string;
  sections: { href: string; label: string }[];
  pages: { href: StaticPathname; label: string }[];
};

/**
 * The homepage's top bar. Transparent over the dawn photograph; once the visitor scrolls, it becomes a solid bar
 * pinned to the top so every other page (places to eat, map, trips, favorites) stays one tap away.
 */
export function HomeTopBar({ labels, isSignedIn }: { labels: Labels; isSignedIn: boolean }) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const update = () => setSolid(window.scrollY > 40);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const light = solid || open;
  const link = "rounded-full px-3 py-2 transition-colors";
  const linkTone = light ? "hover:bg-[var(--d-ink)]/5" : "hover:bg-white/15";

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow,color] duration-300",
        light ? "bg-[#fffaf1]/95 text-[var(--d-ink)] shadow-[0_1px_0_rgb(28_37_48/0.08)]" : "text-white"
      )}
    >
      <nav aria-label={labels.nav} className="flex h-16 items-center gap-3 px-[var(--d-gutter)]">
        <Link
          aria-label={labels.home}
          className="flex shrink-0 items-center gap-2.5"
          href="/"
          onClick={() => setOpen(false)}
        >
          <BrandLogo className="size-9" priority />
          <span className="d-title hidden text-lg sm:inline">{labels.brand}</span>
        </Link>

        <ul className="ml-6 hidden items-center text-sm lg:flex">
          {labels.sections.map((item) => (
            <li key={item.href}>
              <a className={cn(link, linkTone)} href={item.href}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        <ul className="ml-auto hidden items-center text-sm font-semibold md:flex">
          {labels.pages.map((item) => (
            <li key={item.href}>
              <Link className={cn(link, linkTone)} href={item.href}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2 md:ml-3">
          <LanguageSwitcher className="text-content" isSignedIn={isSignedIn} />
          <button
            aria-controls="home-menu"
            aria-expanded={open}
            aria-label={open ? labels.close : labels.menu}
            className={cn("grid size-11 place-items-center rounded-full md:hidden", linkTone)}
            onClick={() => setOpen((value) => !value)}
            type="button"
          >
            {open ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
          </button>
        </div>
      </nav>

      {open ? (
        <div className="border-t border-[var(--d-ink)]/10 px-[var(--d-gutter)] pb-5 md:hidden" id="home-menu">
          <ul className="grid gap-1 py-3 text-base">
            {labels.sections.map((item) => (
              <li key={item.href}>
                <a
                  className="block rounded-xl px-3 py-2.5 hover:bg-[var(--d-ink)]/5"
                  href={item.href}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <ul className="grid gap-1 border-t border-[var(--d-ink)]/10 pt-3 text-base font-semibold">
            {labels.pages.map((item) => (
              <li key={item.href}>
                <Link
                  className="block rounded-xl px-3 py-2.5 hover:bg-[var(--d-ink)]/5"
                  href={item.href}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </header>
  );
}
