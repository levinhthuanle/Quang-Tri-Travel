import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.terms");
  return { title: t("metaTitle") };
}

export default async function TermsPage() {
  const t = await getTranslations("legal.terms");
  return (
    <LegalPage
      lead={t("lead")}
      sections={t.raw("sections") as Array<{ title: string; items: string[] }>}
      title={t("title")}
    />
  );
}
