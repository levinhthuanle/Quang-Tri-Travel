import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { Link, getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tours.assistant");
  return { title: t("metaTitle") };
}

/**
 * The trip assistant. The AI is not built yet (see specs/007-ai-trip-assistant), so the page says so honestly,
 * echoes the question and points to what already works.
 */
export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [locale, t, params] = await Promise.all([
    getLocale() as Promise<AppLocale>,
    getTranslations("tours.assistant"),
    searchParams
  ]);
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const question = raw?.trim().slice(0, 300) || null;

  return (
    <AppShell>
      <PageContainer>
        <div className="mx-auto max-w-2xl">
          <h1 className="text-3xl font-bold md:text-4xl">{t("title")}</h1>

          <div className="mt-8 flex flex-col gap-4" aria-live="polite">
            {question ? (
              <div className="ml-auto max-w-[85%] rounded-3xl rounded-tr-md bg-ink px-5 py-3 text-white">
                <p className="text-xs font-semibold text-white/60">{t("you")}</p>
                <p className="mt-1 leading-7">{question}</p>
              </div>
            ) : null}
            <div className="max-w-[90%] rounded-3xl rounded-tl-md bg-white/85 px-5 py-4 shadow-panel">
              <p className="leading-7 text-stone-700">{question ? t("notReady") : t("empty")}</p>
              {question ? (
                <>
                  <p className="mt-4 text-sm font-semibold">{t("meanwhile")}</p>
                  <ul className="mt-2 flex flex-col gap-2 text-sm">
                    <li>
                      <Link
                        className="font-semibold text-brand-strong underline underline-offset-4"
                        href="/tour-generator"
                      >
                        {t("generator")}
                      </Link>
                    </li>
                    <li>
                      <a
                        className="font-semibold text-brand-strong underline underline-offset-4"
                        href={`${getPathname({ href: "/", locale })}#chieu`}
                      >
                        {t("samples")}
                      </a>
                    </li>
                    <li>
                      <Link
                        className="font-semibold text-brand-strong underline underline-offset-4"
                        href="/restaurants"
                      >
                        {t("restaurants")}
                      </Link>
                    </li>
                  </ul>
                </>
              ) : null}
            </div>
          </div>

          <form action={getPathname({ href: "/assistant", locale })} className="mt-8 flex gap-2" method="get">
            <label className="sr-only" htmlFor="assistant-q">
              {t("askLabel")}
            </label>
            <input
              className="min-w-0 flex-1 rounded-full border border-stone-300 bg-white px-5 py-3"
              defaultValue={question ?? ""}
              id="assistant-q"
              maxLength={300}
              name="q"
              required
              type="text"
            />
            <button className="shrink-0 rounded-full bg-ink px-5 py-3 font-semibold text-white" type="submit">
              {t("ask")}
            </button>
          </form>
        </div>
      </PageContainer>
    </AppShell>
  );
}
