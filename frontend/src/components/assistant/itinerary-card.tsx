"use client";

import { AlertTriangle, CheckCircle2, Loader2, Route, Save, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatNumber, type FormatLocale } from "@/lib/format";
import { catalogHref, dayDate, itineraryTotalCost, stopCost, stopLabel, stopTime } from "./itinerary";
import { unwrapEnvelope, type AssistantItinerary } from "./types";

const KNOWN_WARNINGS = [
  "AREA_HAS_NO_STOPS",
  "NO_RESTAURANTS_IN_AREA",
  "NOT_ENOUGH_RESTAURANTS",
  "UNKNOWN_PRICES"
] as const;
type KnownWarning = (typeof KNOWN_WARNINGS)[number];
const isKnownWarning = (code: string): code is KnownWarning => (KNOWN_WARNINGS as readonly string[]).includes(code);

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; tourId: string } | { kind: "failed" };

/** The plan_trip draft: a day-by-day timeline with totals, warnings and "Save as a trip". */
export function ItineraryCard({ itinerary }: { itinerary: AssistantItinerary }) {
  const locale = useLocale() as FormatLocale;
  const t = useTranslations("tours.assistant.itinerary");
  const tStats = useTranslations("tours.stats");
  const tStop = useTranslations("tours.stop");
  const tWarnings = useTranslations("tours.generator.result.warnings");
  const tMeal = useTranslations("enums.mealType");
  const [save, setSave] = useState<SaveState>({ kind: "idle" });

  const unknown = tStats("priceUnknown");
  const codes = itinerary.warningCodes ?? [];
  // Localize when every code is one we know; otherwise show the backend's own sentences.
  const warnings =
    codes.length > 0 && codes.every(isKnownWarning)
      ? codes.map((code) => tWarnings(code as KnownWarning))
      : (itinerary.warnings ?? []);

  async function saveDraft() {
    setSave({ kind: "saving" });
    try {
      const response = await fetch(`/api/assistant/drafts/${encodeURIComponent(itinerary.draftId)}/save`, {
        method: "POST"
      });
      const data = unwrapEnvelope<{ tourId?: string }>(await response.json().catch(() => null));
      if (!response.ok || !data?.tourId) throw new Error("save failed");
      setSave({ kind: "saved", tourId: data.tourId });
    } catch {
      setSave({ kind: "failed" });
    }
  }

  return (
    <section
      aria-label={`${t("label")}: ${itinerary.title}`}
      className="mt-2 w-full rounded-2xl bg-white p-4 text-[#151842] md:max-w-[80%] md:p-5"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#151842]/60">{t("label")}</p>
      <h3 className="mt-1 text-lg font-bold leading-6">{itinerary.title}</h3>
      <p className="mt-0.5 text-sm text-[#151842]/70">
        {[itinerary.areaName, t("days", { count: itinerary.numberOfDays || itinerary.days.length })]
          .filter(Boolean)
          .join(" · ")}
      </p>

      <div className="mt-4 flex flex-col gap-4">
        {itinerary.days.map((day) => {
          const date = dayDate(day.date, locale);
          return (
            <div key={day.day}>
              <h4 className="text-sm font-bold">
                {t("day", { day: day.day })}
                {date ? <span className="font-normal text-[#151842]/60"> · {date}</span> : null}
              </h4>
              <ol className="mt-2 flex flex-col border-l-2 border-[#ffc93c] pl-4">
                {day.stops.map((stop, index) => {
                  const href = catalogHref(stop);
                  const cost = stopCost(stop, locale, unknown);
                  return (
                    <li className="relative py-1.5" key={`${stop.kind}:${stop.slug}:${index}`}>
                      <span
                        aria-hidden="true"
                        className="absolute -left-[23px] top-3 size-3 rounded-full border-2 border-white bg-[#151842]"
                      />
                      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-[#151842]/65">
                        <time className="font-semibold tabular-nums text-[#151842]" dateTime={stop.arrivalAt}>
                          {stopTime(stop, locale)}
                        </time>
                        <span>{stopLabel(stop, (meal) => tMeal(meal), tStop("sightseeing"))}</span>
                        {stop.durationMinutes ? <span>· {t("minutes", { count: stop.durationMinutes })}</span> : null}
                      </p>
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        {href ? (
                          <Link
                            className="font-semibold underline decoration-[#151842]/25 underline-offset-4 hover:decoration-[#151842]"
                            href={href}
                          >
                            {stop.name}
                          </Link>
                        ) : (
                          <span className="font-semibold">{stop.name}</span>
                        )}
                        {cost ? (
                          <span className={stop.isCostKnown ? "tabular-nums" : "text-xs text-[#151842]/60"}>
                            {cost}
                          </span>
                        ) : null}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-[#151842]/[0.06] p-3">
          <dt className="flex items-center gap-1.5 text-xs text-[#151842]/65">
            <Wallet aria-hidden="true" className="size-3.5" />
            {t("totalCost")}
          </dt>
          <dd className="mt-0.5 font-bold tabular-nums">{itineraryTotalCost(itinerary.summary, locale, unknown)}</dd>
        </div>
        <div className="rounded-xl bg-[#151842]/[0.06] p-3">
          <dt className="flex items-center gap-1.5 text-xs text-[#151842]/65">
            <Route aria-hidden="true" className="size-3.5" />
            {t("distance")}
          </dt>
          <dd className="mt-0.5 font-bold tabular-nums">
            {t("km", { value: formatNumber(itinerary.summary.totalDistanceKm ?? 0, locale) })}
          </dd>
        </div>
      </dl>
      {itinerary.summary.unknownCostStops > 0 && itinerary.summary.totalCost ? (
        <p className="mt-2 text-xs text-[#151842]/65">
          {t("unknownCostNote", { count: itinerary.summary.unknownCostStops })}
        </p>
      ) : null}

      {warnings.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-1.5">
          {warnings.map((warning) => (
            <li className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900" key={warning}>
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {warning}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4" aria-live="polite">
        {save.kind === "saved" ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold text-emerald-800">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              {t("saved")}
            </span>
            <Link
              className="rounded-full bg-[#151842] px-4 py-2 text-white transition hover:bg-[#151842]/85"
              href={{ pathname: "/tours/[id]", params: { id: save.tourId } }}
            >
              {t("viewTour")}
            </Link>
          </p>
        ) : (
          <>
            <button
              className="inline-flex items-center gap-2 rounded-full bg-[#ffc93c] px-4 py-2 text-sm font-bold text-[#151842] transition hover:bg-[#151842] hover:text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151842] focus-visible:ring-offset-2"
              disabled={save.kind === "saving"}
              onClick={saveDraft}
              type="button"
            >
              {save.kind === "saving" ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )}
              {save.kind === "saving" ? t("saving") : t("save")}
            </button>
            {save.kind === "failed" ? <p className="mt-2 text-sm text-rose-700">{t("saveFailed")}</p> : null}
          </>
        )}
      </div>
    </section>
  );
}
