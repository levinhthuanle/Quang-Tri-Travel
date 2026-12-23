import { getLocale, getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

/**
 * The chat half of the trip planner. The AI is not built yet (specs/007-ai-trip-assistant): it greets, echoes the
 * question honestly and points to the planner form below. Replace the reply bubble with the real answer later.
 */
export async function TripAssistant({ question }: { question: string | null }) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("tours.assistant");
  const action = getPathname({ href: "/tour-generator", locale });

  return (
    <section aria-label={t("label")} className="rounded-[28px] bg-[#151842] p-5 text-white md:p-6" id="tro-ly">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 font-semibold">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-[#ffc93c] text-[#151842]">
            ✦
          </span>
          {t("name")}
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">{t("soon")}</span>
      </div>

      <div className="mt-5 flex flex-col gap-3" aria-live="polite">
        <p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-3 leading-6 text-[#151842] md:max-w-[60%]">
          {t("greeting")}
        </p>
        {question ? (
          <>
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#ffc93c] px-4 py-3 text-[#151842] md:max-w-[60%]">
              <p className="text-xs font-semibold opacity-70">{t("you")}</p>
              <p className="mt-0.5 leading-6">{question}</p>
            </div>
            <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-3 leading-6 text-[#151842] md:max-w-[60%]">
              <p>{t("notReady")}</p>
              <p className="mt-2">
                {t("useForm")}{" "}
                <a
                  className="font-semibold underline underline-offset-4"
                  href={`${getPathname({ href: "/", locale })}#chieu`}
                >
                  {t("samples")}
                </a>
                .
              </p>
            </div>
          </>
        ) : null}
      </div>

      <form action={action} className="mt-5 flex gap-2" method="get">
        <label className="sr-only" htmlFor="assistant-q">
          {t("askLabel")}
        </label>
        <input
          className="min-w-0 flex-1 rounded-full bg-white/10 px-5 py-3 text-white ring-1 ring-white/20 placeholder:text-white/55 focus:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          defaultValue={question ?? ""}
          id="assistant-q"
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
          {t("ask")}
        </button>
      </form>
    </section>
  );
}
