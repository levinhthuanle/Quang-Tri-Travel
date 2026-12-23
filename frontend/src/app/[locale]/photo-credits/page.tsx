import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal/legal-page";
import { PHOTO_SOURCE_DOMAINS } from "@/config/photo-sources";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.credits");
  return { title: t("metaTitle") };
}

export default async function PhotoCreditsPage() {
  const t = await getTranslations("legal.credits");
  return (
    <LegalPage lead={t("lead")} title={t("title")}>
      <section className="mt-8">
        <h2 className="text-section-title text-content">{t("sourcesTitle")}</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {PHOTO_SOURCE_DOMAINS.map((domain) => (
            <li
              className="rounded-full border border-line bg-surface-elevated px-3 py-1 text-sm text-content-muted"
              key={domain}
            >
              {domain}
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-8">
        <h2 className="text-section-title text-content">{t("mapTitle")}</h2>
        <p className="mt-3 text-sm leading-6 text-content-muted">{t("map")}</p>
      </section>
      <section className="mt-8">
        <h2 className="text-section-title text-content">{t("authorTitle")}</h2>
        <p className="mt-3 text-sm leading-6 text-content-muted">{t("author")}</p>
      </section>
    </LegalPage>
  );
}
