"use client";

import { AlertTriangle, CheckCircle2, Clock, Loader2, Route, Save, Sparkles, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { localizeReason } from "./tour-reason";
import { FormEvent, ReactNode, useMemo, useState } from "react";

import { Button, Input, Select, Textarea } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { formatNumber, formatTime, type FormatLocale } from "@/lib/format";
import { useApiErrorMessage } from "@/i18n/api-error";
import { isPlaceStop, stopCostLabel, stopHref, stopName, totalCostLabel } from "./tour-stop";

type AreaOption = {
  id: string;
  slug: string;
  displayName: string;
  latitude: number;
  longitude: number;
};

type MealType = "BREAKFAST" | "LUNCH" | "SNACK" | "DINNER" | "COFFEE" | "NIGHT";

type SavedStop = {
  id: string;
  kind: "restaurant" | "place";
  stopOrder: number;
  /** null for a place stop (sightseeing). */
  mealType: MealType | null;
  plannedArrivalAt: string;
  estimatedCost: number;
  isCostKnown: boolean;
  estimatedMealMinutes: number;
  estimatedTravelMinutes: number;
  distanceFromPreviousKm: number;
  reason: string;
  restaurant: { name: string; slug: string } | null;
  place: { nameVi: string; nameEn: string | null; slug: string } | null;
};

type SavedTour = {
  id: string;
  title: string;
  totalCost: number;
  totalDistanceKm: number;
  totalTravelMinutes: number;
  stops: SavedStop[];
  summary?: { unknownCostStops?: number };
};

/** Codes of `result.warningCodes`; the wording lives in tours.generator.result.warnings. */
const warningCodes = [
  "AREA_HAS_NO_STOPS",
  "NO_RESTAURANTS_IN_AREA",
  "NOT_ENOUGH_RESTAURANTS",
  "UNKNOWN_PRICES"
] as const;
type WarningCode = (typeof warningCodes)[number];

/** POST /api/food-tours → data: { tour, result } (specs/008-fastapi-backend/contracts/api.md). */
type FoodTourResponse = {
  ok: boolean;
  data?: { tour: SavedTour | null; result?: { warningCodes?: string[] } };
};

type TourGeneratorFormProps = {
  areas: AreaOption[];
  /** Pre-selected area (the one with the most data); falls back to the first area. */
  defaultAreaId?: string;
};

const mealTypeOptions = ["BREAKFAST", "LUNCH", "SNACK", "DINNER"] as const;

const transportModeOptions = ["WALKING", "BICYCLE", "MOTORBIKE", "CAR"] as const;

const preferencePresets = [
  "local-food",
  "street-food",
  "noodle",
  "coffee",
  "seafood",
  "dessert",
  "heritage",
  "market"
] as const;

export function TourGeneratorForm({ areas, defaultAreaId }: TourGeneratorFormProps) {
  const t = useTranslations("tours.generator.form");
  const apiErrorMessage = useApiErrorMessage();
  const tEnums = useTranslations("enums");
  const [selectedAreaId, setSelectedAreaId] = useState(
    areas.some((area) => area.id === defaultAreaId) ? defaultAreaId! : (areas[0]?.id ?? "")
  );
  const [selectedPreferences, setSelectedPreferences] = useState<string[]>(["local-food", "noodle", "coffee"]);
  const [result, setResult] = useState<SavedTour | null>(null);
  const [warnings, setWarnings] = useState<WarningCode[]>([]);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedArea = useMemo(
    () => areas.find((area) => area.id === selectedAreaId) ?? areas[0],
    [areas, selectedAreaId]
  );
  const defaultStartAt = useMemo(() => defaultDateTimeLocal(), []);

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedArea || isSubmitting) return;

    const form = new FormData(event.currentTarget);
    setError("");
    setResult(null);
    setWarnings([]);
    setIsSubmitting(true);

    const mealTypes = form.getAll("mealTypes").map(String).filter(Boolean);

    const payload = {
      title: stringValue(form, "title", t("defaultTitle", { area: selectedArea.displayName })),
      areaId: selectedArea.id,
      startAddress: stringValue(form, "startAddress", t("defaultStartAddress", { area: selectedArea.displayName })),
      startLatitude: selectedArea.latitude,
      startLongitude: selectedArea.longitude,
      startAt: stringValue(form, "startAt", defaultStartAt),
      durationHours: numberValue(form, "durationHours", 10),
      numberOfDays: 1,
      budget: numberValue(form, "budget", 600000),
      numberOfPeople: numberValue(form, "numberOfPeople", 2),
      transportMode: stringValue(form, "transportMode", "MOTORBIKE"),
      preferences: selectedPreferences,
      vegetarian: form.get("vegetarian") === "on",
      allergies: splitCsv(stringValue(form, "allergies", "")),
      desiredStops: numberValue(form, "desiredStops", 4),
      maxDistanceKm: numberValue(form, "maxDistanceKm", 20),
      mealTypes: mealTypes.length > 0 ? mealTypes : [...mealTypeOptions]
    };

    try {
      const response = await fetch("/api/food-tours", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const body = (await response.json()) as FoodTourResponse;

      const tour = body.ok ? body.data?.tour : null;
      if (!response.ok || !tour) {
        setError(apiErrorMessage(body, t("failed")));
        return;
      }

      setResult(tour);
      setWarnings(
        (body.data?.result?.warningCodes ?? []).filter((code): code is WarningCode =>
          (warningCodes as readonly string[]).includes(code)
        )
      );
    } catch {
      setError(t("unavailable"));
    } finally {
      setIsSubmitting(false);
    }
  }

  function togglePreference(value: string) {
    setSelectedPreferences((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[430px_1fr]">
      <form
        aria-busy={isSubmitting}
        className="space-y-4 rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel"
        onSubmit={submitForm}
      >
        <div>
          <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
          <h2 className="mt-2 text-section-title text-content">{t("title")}</h2>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-content">{t("routeBasics")}</legend>

          <label className="block">
            <span className="text-sm font-semibold text-content-muted">{t("titleLabel")}</span>
            <Input
              className="mt-2"
              defaultValue={t("defaultTitle", { area: selectedArea?.displayName ?? "Quảng Trị" })}
              // Re-mount on area change so the suggested title follows the chosen area (like the start address).
              key={selectedArea?.id}
              name="title"
              required
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-content-muted">{t("area")}</span>
            <Select
              className="mt-2"
              name="areaId"
              onChange={(event) => setSelectedAreaId(event.target.value)}
              value={selectedAreaId}
            >
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.displayName}
                </option>
              ))}
            </Select>
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-content-muted">{t("startAddress")}</span>
            <Input
              className="mt-2"
              defaultValue={
                selectedArea ? t("defaultStartAddress", { area: selectedArea.displayName }) : t("fallbackStartAddress")
              }
              key={selectedArea?.id}
              name="startAddress"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-semibold text-content-muted">{t("startTime")}</span>
              <Input className="mt-2" defaultValue={defaultStartAt} name="startAt" required type="datetime-local" />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-content-muted">{t("transport")}</span>
              <Select className="mt-2" defaultValue="MOTORBIKE" name="transportMode">
                {transportModeOptions.map((mode) => (
                  <option key={mode} value={mode}>
                    {tEnums(`transportMode.${mode}`)}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-content">{t("budgetAndGroup")}</legend>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-semibold text-content-muted">{t("budget")}</span>
              <Input className="mt-2" defaultValue={600000} min={20000} name="budget" required type="number" />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-content-muted">{t("people")}</span>
              <Input className="mt-2" defaultValue={2} max={20} min={1} name="numberOfPeople" required type="number" />
            </label>
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-content">{t("taste")}</legend>

          <div className="flex flex-wrap gap-2">
            {preferencePresets.map((preference) => {
              const isSelected = selectedPreferences.includes(preference);
              return (
                <button
                  aria-pressed={isSelected}
                  className={`rounded-full border px-3 py-2 text-xs font-bold transition ${
                    isSelected
                      ? "border-brand bg-brand-soft text-brand-strong"
                      : "border-line bg-surface-elevated text-content-muted hover:border-brand"
                  }`}
                  key={preference}
                  onClick={() => togglePreference(preference)}
                  type="button"
                >
                  {tEnums(`tag.${preference}`)}
                </button>
              );
            })}
          </div>

          <label className="flex min-h-11 items-center gap-3 rounded-app border border-line bg-surface-elevated px-3 text-sm font-semibold text-content">
            <input className="size-4 accent-brand" name="vegetarian" type="checkbox" />
            {t("vegetarian")}
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-content-muted">{t("allergies")}</span>
            <Textarea className="mt-2" name="allergies" placeholder={t("allergiesPlaceholder")} rows={2} />
          </label>
        </fieldset>

        <details className="rounded-app border border-line bg-surface/70 p-4">
          <summary className="cursor-pointer text-sm font-bold text-content">{t("advanced")}</summary>

          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="text-sm font-semibold text-content-muted">{t("stops")}</span>
                <Input className="mt-2" defaultValue={4} max={8} min={1} name="desiredStops" type="number" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-content-muted">{t("hours")}</span>
                <Input className="mt-2" defaultValue={10} max={16} min={2} name="durationHours" type="number" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-content-muted">{t("maxKm")}</span>
                <Input className="mt-2" defaultValue={20} max={80} min={1} name="maxDistanceKm" type="number" />
              </label>
            </div>

            <div>
              <p className="text-sm font-semibold text-content-muted">{t("mealPeriods")}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {mealTypeOptions.map((mealType) => (
                  <label
                    className="flex min-h-10 items-center gap-2 rounded-app border border-line bg-surface-elevated px-3 text-sm font-semibold"
                    key={mealType}
                  >
                    <input
                      className="size-4 accent-brand"
                      defaultChecked
                      name="mealTypes"
                      type="checkbox"
                      value={mealType}
                    />
                    {tEnums(`mealType.${mealType}`)}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </details>

        {error ? (
          <div className="flex gap-3 rounded-app border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
            <AlertTriangle aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
            <p>{error}</p>
          </div>
        ) : null}

        <Button fullWidth isLoading={isSubmitting} loadingLabel={t("submitting")} type="submit">
          <Sparkles aria-hidden="true" size={18} />
          {t("submit")}
        </Button>
      </form>

      <TourResultPanel isLoading={isSubmitting} result={result} warnings={warnings} />
    </div>
  );
}

function TourResultPanel({
  isLoading,
  result,
  warnings
}: {
  isLoading: boolean;
  result: SavedTour | null;
  warnings: WarningCode[];
}) {
  return (
    <section className="rounded-[28px] bg-surface-elevated/[0.65] p-5 shadow-panel">
      {isLoading ? (
        <GeneratingState />
      ) : result ? (
        <GeneratedResult result={result} warnings={warnings} />
      ) : (
        <EmptyResult />
      )}
    </section>
  );
}

function GeneratedResult({ result, warnings }: { result: SavedTour; warnings: WarningCode[] }) {
  const t = useTranslations("tours.generator.result");
  const tStats = useTranslations("tours.stats");
  const tStop = useTranslations("tours.stop");
  const tCommon = useTranslations("common");
  const tEnums = useTranslations("enums");
  const locale = useLocale() as FormatLocale;
  const unknownCostStops =
    result.summary?.unknownCostStops ?? result.stops.filter((stop) => !isPlaceStop(stop) && !stop.isCostKnown).length;

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <Badge variant="success">
            <CheckCircle2 aria-hidden="true" size={13} />
            {t("saved")}
          </Badge>
          <h2 className="mt-3 text-page-title text-content">{result.title}</h2>
        </div>
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-app bg-success px-4 py-3 text-sm font-bold text-content-inverse"
          href={{ pathname: "/tours/[id]", params: { id: result.id } }}
        >
          <Save aria-hidden="true" size={16} />
          {t("viewTour")}
        </Link>
      </div>

      {warnings.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {warnings.map((code) => (
            <li
              className="flex gap-2 rounded-app border border-line bg-surface-muted p-3 text-sm text-content-muted"
              key={code}
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 shrink-0 text-brand-strong" size={16} />
              {t(`warnings.${code}`)}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <MetricCard
          icon={<Wallet aria-hidden="true" size={18} />}
          label={tStats("totalCost")}
          note={
            unknownCostStops > 0 && result.totalCost > 0 ? tStats("unknownCostNote", { count: unknownCostStops }) : null
          }
          value={totalCostLabel(result.totalCost, unknownCostStops, locale, tStats("priceUnknown"))}
        />
        <MetricCard
          icon={<Clock aria-hidden="true" size={18} />}
          label={tStats("travelTime")}
          value={tCommon("minutes", { count: result.totalTravelMinutes })}
        />
        <MetricCard
          icon={<Route aria-hidden="true" size={18} />}
          label={tStats("distance")}
          value={tStats("approxKm", { value: formatNumber(result.totalDistanceKm, locale) })}
        />
      </div>

      <div className="mt-5 space-y-3">
        {result.stops.map((stop) => {
          const isPlace = isPlaceStop(stop);
          const cost = stopCostLabel(stop, locale, tStats("priceUnknown"));
          return (
            <article className="rounded-app border border-line bg-surface-elevated p-4" key={stop.id}>
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-sm font-bold text-brand-strong">
                    #{stop.stopOrder}{" "}
                    {isPlace || !stop.mealType ? tStop("sightseeing") : tEnums(`mealType.${stop.mealType}`)} ·{" "}
                    {formatTime(stop.plannedArrivalAt, locale)}
                  </p>
                  <Link
                    className="mt-1 block text-card-title text-content transition hover:text-brand-strong"
                    href={stopHref(stop)}
                  >
                    {stopName(stop, locale)}
                  </Link>
                  <p className="mt-2 text-sm leading-6 text-content-muted">
                    {localizeReason(
                      stop.reason,
                      (key, values) => tStop(`reasons.${key}`, values),
                      (meal) => tEnums(`mealType.${meal}` as Parameters<typeof tEnums>[0])
                    )}
                  </p>
                </div>
                {cost ? (
                  <p className={`shrink-0 font-bold ${stop.isCostKnown ? "text-success" : "text-content-muted"}`}>
                    {cost}
                  </p>
                ) : (
                  <Badge variant="info">{tStop("place")}</Badge>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function GeneratingState() {
  const t = useTranslations("tours.generator.result");
  const steps = [t("steps.filter"), t("steps.score"), t("steps.estimate")];

  return (
    <div className="grid min-h-[560px] place-items-center rounded-app bg-surface-muted p-8 text-center">
      <div>
        <Loader2 className="mx-auto animate-spin text-brand" size={42} />
        <h2 className="mt-4 text-section-title text-content">{t("generatingTitle")}</h2>
        <div className="mx-auto mt-5 grid max-w-md gap-3 text-left">
          {steps.map((item) => (
            <div
              className="h-12 rounded-app bg-surface-elevated px-4 py-3 text-sm font-semibold text-content-muted"
              key={item}
            >
              {item}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EmptyResult() {
  const t = useTranslations("tours.generator.result");

  return (
    <div className="grid min-h-[560px] place-items-center rounded-app bg-surface-muted p-8 text-center">
      <div>
        <Sparkles className="mx-auto text-brand" size={42} />
        <h2 className="mt-4 text-section-title text-content">{t("emptyTitle")}</h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-content-muted">{t("emptyBody")}</p>
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  note,
  value
}: {
  icon: ReactNode;
  label: string;
  note?: string | null;
  value: string;
}) {
  return (
    <article className="rounded-app bg-surface-muted p-4">
      <div className="flex items-center gap-2 text-brand-strong">
        {icon}
        <p className="text-sm font-semibold">{label}</p>
      </div>
      <p className="mt-2 text-xl font-bold text-content">{value}</p>
      {note ? <p className="mt-1 text-xs text-content-muted">{note}</p> : null}
    </article>
  );
}

function stringValue(form: FormData, key: string, fallback: string) {
  const value = String(form.get(key) ?? "").trim();
  return value || fallback;
}

function numberValue(form: FormData, key: string, fallback: number) {
  const value = Number(form.get(key));
  return Number.isFinite(value) ? value : fallback;
}

function splitCsv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function defaultDateTimeLocal() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(7, 30, 0, 0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(
    2,
    "0"
  )}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
