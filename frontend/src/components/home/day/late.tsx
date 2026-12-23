import { getLocale, getTranslations } from "next-intl/server";
import { Link, getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

/** 20:30 · Before bed: plan tomorrow with the trip assistant. A plain GET form, so it works without JavaScript. */
export async function Late() {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("home.late");
  const examples = t.raw("examples") as string[];
  const action = getPathname({ href: "/tour-generator", locale });

  return (
    <section
      aria-labelledby="late-title"
      className="day-late px-[var(--d-gutter)] py-20 md:py-28"
      data-hour="late"
      id="tro-ly"
    >
      <div className="grid gap-12 lg:grid-cols-[1fr_minmax(0,34rem)] lg:items-end">
        <div data-reveal>
          <p className="flex items-end gap-4">
            <span className="sr-only">{`${t("time")}, ${t("label")}`}</span>
            <span aria-hidden="true" className="d-hour text-[clamp(5.5rem,19vw,16rem)]">
              {t("time")}
            </span>
            <span aria-hidden="true" className="mb-[0.6em] whitespace-nowrap text-sm font-semibold">
              {t("label")}
            </span>
          </p>
          <h2 className="d-title mt-6 max-w-[14ch] text-[clamp(2.5rem,6vw,5.25rem)]" id="late-title">
            {t("title")}
          </h2>
          <p className="mt-4 max-w-[52ch] text-lg leading-8 text-white/85">{t("lead")}</p>
        </div>

        <div className="rounded-3xl bg-white/[0.06] p-5 ring-1 ring-white/15 md:p-6" data-reveal>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 font-semibold">
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-full bg-[#ffc93c] text-[#151842]"
              >
                ✦
              </span>
              {t("assistantName")}
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">{t("soon")}</span>
          </div>
          <p className="mt-5 max-w-[30ch] rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-[15px] leading-6 text-[#151842]">
            {t("greeting")}
          </p>

          <form action={action} className="mt-6 flex gap-2" method="get">
            <label className="sr-only" htmlFor="late-q">
              {t("inputLabel")}
            </label>
            <input
              className="min-w-0 flex-1 rounded-full bg-white/10 px-5 py-3 text-white placeholder:text-white/55 ring-1 ring-white/20 focus:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              id="late-q"
              maxLength={300}
              name="q"
              placeholder={t("placeholder")}
              required
              type="text"
            />
            <button
              className="shrink-0 rounded-full bg-[#ffc93c] px-5 py-3 font-semibold text-[#151842] transition hover:bg-white"
              type="submit"
            >
              {t("send")}
            </button>
          </form>

          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-white/60">{t("examplesLabel")}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {examples.map((q) => (
              <li key={q}>
                <Link
                  className="block rounded-full px-4 py-2 text-sm ring-1 ring-white/25 transition hover:bg-white hover:text-[#151842]"
                  href={{ pathname: "/tour-generator", query: { q } }}
                >
                  {q}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
