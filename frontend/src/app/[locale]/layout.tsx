import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { BackgroundMusicPlayerLazy } from "@/components/music/background-music-player-lazy";
import { brand } from "@/config/brand";
import { ClientMessages } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";
import "leaflet/dist/leaflet.css";
import "../globals.css";

// Self-hosted at build time by next/font (research R8): no runtime request to Google.
const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  // Only weights actually used (font-normal/semibold/bold). Each weight adds files that compete with the LCP image.
  weight: ["400", "600", "700"],
  display: "swap",
  variable: "--font-be-vietnam-pro"
});

function getMetadataBase() {
  const rawUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!rawUrl) return new URL("http://localhost:3000");
  const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl.replace(/^\/+/, "")}`;
  try {
    return new URL(normalizedUrl);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "meta" });

  return {
    title: { default: `${brand.name} · ${brand.slogan[locale]}`, template: `%s | ${brand.name}` },
    description: brand.description[locale],
    applicationName: brand.name,
    keywords: t("keywords").split(",").map((keyword) => keyword.trim()),
    metadataBase: getMetadataBase(),
    // Per-page hreflang alternates are also sent as an HTTP Link header by the next-intl middleware.
    alternates: { languages: { vi: "/", en: "/en", "x-default": "/" } },
    openGraph: {
      siteName: brand.name,
      locale: locale === "vi" ? "vi_VN" : "en_US",
      type: "website"
    }
  };
}

export const viewport: Viewport = {
  themeColor: "#B4531F"
};

export default async function LocaleLayout({
  children,
  params
}: Readonly<{
  children: ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html className={beVietnamPro.variable} data-scroll-behavior="smooth" lang={locale} suppressHydrationWarning>
      <body>
        <ClientMessages>
          {children}
          <BackgroundMusicPlayerLazy />
        </ClientMessages>
      </body>
    </html>
  );
}
