import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { formatDate } from "@/lib/format";
import type { AppLocale } from "@/i18n/routing";

/** Last time the privacy, terms and credits summaries were reviewed. */
export const LEGAL_UPDATED_AT = "2026-12-23";

type Section = { title: string; items: string[] };

/** Shared layout for the short legal pages (privacy, terms, credits). */
export async function LegalPage({
  title,
  lead,
  sections,
  children
}: {
  title: string;
  lead: string;
  sections?: Section[];
  children?: React.ReactNode;
}) {
  const [locale, t] = await Promise.all([getLocale() as Promise<AppLocale>, getTranslations("legal.page")]);
  return (
    <AppShell>
      <PageContainer size="5xl">
        <article className="rounded-[28px] bg-surface-elevated/[0.88] p-6 shadow-panel md:p-10">
          <p className="text-sm font-semibold text-brand-strong">
            {t("draft", { date: formatDate(LEGAL_UPDATED_AT, locale) })}
          </p>
          <h1 className="mt-2 text-page-title text-content">{title}</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-content-muted">{lead}</p>
          {sections?.map((section) => (
            <section className="mt-8" key={section.title}>
              <h2 className="text-section-title text-content">{section.title}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-content-muted">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
          {children}
        </article>
      </PageContainer>
    </AppShell>
  );
}
