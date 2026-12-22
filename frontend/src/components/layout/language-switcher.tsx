"use client";

import { Languages } from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** Saved before navigating so src/proxy.ts does not bounce the visitor back to the previous language. */
function rememberLocale(locale: AppLocale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}

/**
 * Vietnamese is the default; English is opt-in (spec 001 US2, contracts/profile-locale.md).
 * Switching keeps the current page and query, remembers the choice in a cookie (applied by src/proxy.ts),
 * and saves it to the profile when signed in.
 */
export function LanguageSwitcher({
  isSignedIn = false,
  className,
  tone = "app"
}: {
  isSignedIn?: boolean;
  className?: string;
  /** "lacquer": the homepage's dark editorial world (square, sand hairline, ivory type). */
  tone?: "app" | "lacquer";
}) {
  const lacquer = tone === "lacquer";
  const t = useTranslations("common.language");
  const locale = useLocale();
  const pathname = usePathname();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function switchTo(next: AppLocale) {
    if (next === locale) return;
    rememberLocale(next);
    if (isSignedIn) {
      void fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLocale: next })
      }).catch(() => undefined);
    }
    const query = Object.fromEntries(searchParams.entries());
    startTransition(() => {
      router.replace(
        // pathname + params always come from the current route, so this pairing is valid.
        // @ts-expect-error -- next-intl cannot correlate a dynamic pathname with its params at compile time.
        { pathname, params, query },
        { locale: next, scroll: false }
      );
    });
  }

  return (
    <div
      aria-label={t("label")}
      className={cn(
        lacquer
          ? "inline-flex items-center gap-0.5 border border-[var(--sm-seam)] p-0.5"
          : "inline-flex items-center gap-1 rounded-app border border-line bg-surface-elevated p-1",
        className
      )}
      role="group"
    >
      {lacquer ? null : <Languages aria-hidden="true" className="ml-1 text-content-subtle" size={16} />}
      {routing.locales.map((item) => (
        <button
          aria-label={`${item}, ${t("switchTo", { language: t(item) })}`}
          aria-pressed={item === locale}
          className={cn(
            lacquer
              ? "min-h-9 min-w-10 px-2 text-xs font-semibold transition-colors"
              : "min-h-9 min-w-10 rounded-app-sm px-2 text-xs font-bold uppercase transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20",
            lacquer
              ? item === locale
                ? "bg-[var(--sm-sand)] text-[var(--sm-ink)]"
                : "text-[var(--sm-ivory)] hover:text-[var(--sm-sand)]"
              : item === locale
                ? "bg-brand text-white"
                : "text-content-muted hover:text-content",
            isPending && "opacity-60"
          )}
          disabled={isPending}
          key={item}
          lang={item}
          onClick={() => switchTo(item)}
          type="button"
        >
          {item}
        </button>
      ))}
    </div>
  );
}
