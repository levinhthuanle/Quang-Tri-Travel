"use client";

import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Button, Input, Select, Textarea } from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { formatVnd } from "@/lib/format";
import { useApiErrorMessage } from "@/i18n/api-error";

type MealType = "BREAKFAST" | "LUNCH" | "SNACK" | "DINNER" | "COFFEE" | "NIGHT";

/** A restaurant stop (`restaurantId` + `mealType`) or a tourist-place stop (`placeId`, fixed, no meal, no price). */
type TourStopDraft = {
  clientId: string;
  restaurantId: string | null;
  placeId: string | null;
  placeName: string | null;
  mealType: MealType | null;
  plannedArrivalAt: string;
  estimatedMealMinutes: number;
  estimatedCost: number;
  reason: string;
};

type RestaurantOption = {
  id: string;
  name: string;
  minPrice: number;
  maxPrice: number;
  hasPriceInfo: boolean;
  averageMealMinutes: number;
};

type TourPlanEditorProps = {
  tourId: string;
  title: string;
  numberOfPeople: number;
  initialStops: Array<{
    id: string;
    restaurantId: string | null;
    placeId: string | null;
    placeName: string | null;
    mealType: MealType | null;
    plannedArrivalAt: string;
    estimatedMealMinutes: number;
    estimatedCost: number;
    reason: string;
  }>;
  restaurantOptions: RestaurantOption[];
};

const mealTypes: MealType[] = ["BREAKFAST", "LUNCH", "SNACK", "DINNER", "COFFEE", "NIGHT"];

export function TourPlanEditor({
  tourId,
  title,
  numberOfPeople,
  initialStops,
  restaurantOptions
}: TourPlanEditorProps) {
  const t = useTranslations("tours.editor");
  const apiErrorMessage = useApiErrorMessage();
  const tEnums = useTranslations("enums");
  const tStats = useTranslations("tours.stats");
  const locale = useLocale();

  function priceRangeLabel(option: RestaurantOption) {
    if (!option.hasPriceInfo) return tStats("priceUnknown");
    return `${formatVnd(option.minPrice, locale)} - ${formatVnd(option.maxPrice, locale)}`;
  }
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [stops, setStops] = useState<TourStopDraft[]>(
    initialStops.map((stop) => ({
      ...stop,
      clientId: stop.id,
      plannedArrivalAt: toDateTimeLocal(stop.plannedArrivalAt)
    }))
  );
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const restaurantById = useMemo(
    () => new Map(restaurantOptions.map((restaurant) => [restaurant.id, restaurant])),
    [restaurantOptions]
  );
  const selectedRestaurantIds = new Set(stops.map((stop) => stop.restaurantId).filter(Boolean));
  const addableRestaurants = restaurantOptions.filter((restaurant) => !selectedRestaurantIds.has(restaurant.id));

  function updateStop(index: number, patch: Partial<TourStopDraft>) {
    setStops((current) => current.map((stop, stopIndex) => (stopIndex === index ? { ...stop, ...patch } : stop)));
  }

  function changeRestaurant(index: number, restaurantId: string) {
    const restaurant = restaurantById.get(restaurantId);
    updateStop(index, {
      restaurantId,
      estimatedMealMinutes: restaurant?.averageMealMinutes ?? stops[index].estimatedMealMinutes,
      estimatedCost: restaurant ? estimatedGroupCost(restaurant, numberOfPeople) : stops[index].estimatedCost
    });
  }

  function moveStop(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= stops.length) return;
    setStops((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  function removeStop(index: number) {
    if (stops.length <= 1) {
      setError(t("needsOneStop"));
      return;
    }
    setError("");
    setStops((current) => current.filter((_, stopIndex) => stopIndex !== index));
  }

  function addStop() {
    const restaurant = addableRestaurants[0];
    if (!restaurant) {
      setError(t("noMoreRestaurants"));
      return;
    }

    const previousTime = stops.at(-1)?.plannedArrivalAt;
    setStops((current) => [
      ...current,
      {
        clientId: `new-${Date.now()}`,
        restaurantId: restaurant.id,
        placeId: null,
        placeName: null,
        mealType: "SNACK",
        plannedArrivalAt: nextDateTimeLocal(previousTime),
        estimatedMealMinutes: restaurant.averageMealMinutes,
        estimatedCost: estimatedGroupCost(restaurant, numberOfPeople),
        reason: t("manualReason")
      }
    ]);
    setError("");
  }

  async function savePlan() {
    setError("");
    setIsSaving(true);

    try {
      const response = await fetch(`/api/food-tours/${tourId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle,
          stops: stops.map((stop) => ({
            ...(stop.placeId
              ? { placeId: stop.placeId }
              : { restaurantId: stop.restaurantId, mealType: stop.mealType }),
            plannedArrivalAt: new Date(stop.plannedArrivalAt).toISOString(),
            estimatedMealMinutes: Number(stop.estimatedMealMinutes),
            estimatedCost: stop.placeId ? 0 : Number(stop.estimatedCost),
            reason: stop.reason
          }))
        })
      });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !body?.ok) {
        setError(apiErrorMessage(body, t("saveFailed")));
        return;
      }

      setIsOpen(false);
      router.refresh();
    } catch {
      setError(t("saveNetwork"));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-[28px] bg-surface-elevated/[0.88] p-5 shadow-panel md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase text-brand-strong">{t("eyebrow")}</p>
          <h2 className="mt-1 text-section-title text-content">{t("title")}</h2>
          <p className="mt-1 text-sm leading-6 text-content-muted">{t("description")}</p>
        </div>
        <Button onClick={() => setIsOpen((value) => !value)} variant={isOpen ? "outline" : "primary"}>
          {isOpen ? t("close") : t("open")}
        </Button>
      </div>

      {isOpen ? (
        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="text-sm font-bold text-content">{t("tourTitle")}</span>
            <Input className="mt-2" onChange={(event) => setDraftTitle(event.target.value)} value={draftTitle} />
          </label>

          <div className="space-y-3">
            {stops.map((stop, index) => {
              const restaurant = stop.restaurantId ? restaurantById.get(stop.restaurantId) : undefined;
              const isPlace = Boolean(stop.placeId);

              return (
                <article className="rounded-app border border-line bg-surface-elevated p-4" key={stop.clientId}>
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <div className="grid size-12 place-items-center rounded-app bg-brand-soft text-brand-strong">
                          <span className="text-lg font-bold">{index + 1}</span>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-content-subtle">{t("stop")}</p>
                          <p className="font-bold text-content">
                            {isPlace ? (stop.placeName ?? t("place")) : (restaurant?.name ?? t("restaurantFallback"))}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          aria-label={t("moveUp")}
                          className="inline-flex min-h-10 items-center gap-2 rounded-app border border-line bg-surface-muted px-3 text-sm font-semibold text-content-muted disabled:opacity-40"
                          disabled={index === 0}
                          onClick={() => moveStop(index, -1)}
                          type="button"
                        >
                          <ArrowUp aria-hidden="true" size={15} />
                          {t("up")}
                        </button>
                        <button
                          aria-label={t("moveDown")}
                          className="inline-flex min-h-10 items-center gap-2 rounded-app border border-line bg-surface-muted px-3 text-sm font-semibold text-content-muted disabled:opacity-40"
                          disabled={index === stops.length - 1}
                          onClick={() => moveStop(index, 1)}
                          type="button"
                        >
                          <ArrowDown aria-hidden="true" size={15} />
                          {t("down")}
                        </button>
                        <Button onClick={() => removeStop(index)} variant="danger">
                          <Trash2 aria-hidden="true" size={16} />
                          {t("remove")}
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
                      <div className="grid gap-4">
                        {isPlace ? (
                          <div>
                            <span className="text-sm font-bold text-content">{t("place")}</span>
                            <p className="mt-2 rounded-app border border-line bg-surface-muted px-3 py-2 text-sm font-semibold text-content">
                              {stop.placeName ?? t("place")}
                            </p>
                            <p className="mt-1 text-xs text-content-muted">{t("placeHint")}</p>
                          </div>
                        ) : (
                          <label>
                            <span className="text-sm font-bold text-content">{t("restaurant")}</span>
                            <Select
                              className="mt-2"
                              onChange={(event) => changeRestaurant(index, event.target.value)}
                              value={stop.restaurantId ?? ""}
                            >
                              {restaurant ? (
                                <option value={restaurant.id}>
                                  {restaurant.name} ({priceRangeLabel(restaurant)})
                                </option>
                              ) : null}
                              {addableRestaurants.map((option) => (
                                <option key={option.id} value={option.id}>
                                  {option.name} ({priceRangeLabel(option)})
                                </option>
                              ))}
                            </Select>
                          </label>
                        )}
                        <label>
                          <span className="text-sm font-bold text-content">{t("reason")}</span>
                          <Textarea
                            className="mt-2 min-h-28"
                            onChange={(event) => updateStop(index, { reason: event.target.value })}
                            value={stop.reason}
                          />
                        </label>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                        {isPlace ? null : (
                          <label>
                            <span className="text-sm font-bold text-content">{t("meal")}</span>
                            <Select
                              className="mt-2"
                              onChange={(event) => updateStop(index, { mealType: event.target.value as MealType })}
                              value={stop.mealType ?? "SNACK"}
                            >
                              {mealTypes.map((mealType) => (
                                <option key={mealType} value={mealType}>
                                  {tEnums(`mealType.${mealType}`)}
                                </option>
                              ))}
                            </Select>
                          </label>
                        )}
                        <label>
                          <span className="text-sm font-bold text-content">{t("arrival")}</span>
                          <Input
                            className="mt-2"
                            onChange={(event) => updateStop(index, { plannedArrivalAt: event.target.value })}
                            type="datetime-local"
                            value={stop.plannedArrivalAt}
                          />
                        </label>
                        <label>
                          <span className="text-sm font-bold text-content">
                            {isPlace ? t("visitMinutes") : t("mealMinutes")}
                          </span>
                          <Input
                            className="mt-2"
                            min={5}
                            onChange={(event) =>
                              updateStop(index, { estimatedMealMinutes: Number(event.target.value) })
                            }
                            type="number"
                            value={stop.estimatedMealMinutes}
                          />
                        </label>
                        {isPlace ? null : (
                          <label>
                            <span className="text-sm font-bold text-content">{t("cost")}</span>
                            <Input
                              className="mt-2"
                              min={0}
                              onChange={(event) => updateStop(index, { estimatedCost: Number(event.target.value) })}
                              placeholder={restaurant && !restaurant.hasPriceInfo ? tStats("priceUnknown") : undefined}
                              type="number"
                              value={
                                restaurant && !restaurant.hasPriceInfo && !stop.estimatedCost ? "" : stop.estimatedCost
                              }
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {error ? <p className="rounded-app bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}

          <div className="flex flex-wrap gap-2">
            <Button disabled={addableRestaurants.length === 0} onClick={addStop} variant="outline">
              <Plus aria-hidden="true" size={16} />
              {t("addStop")}
            </Button>
            <Button isLoading={isSaving} loadingLabel={t("saving")} onClick={savePlan}>
              <Save aria-hidden="true" size={16} />
              {t("save")}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Group cost from the listed price range; 0 (left for the traveller to fill in) when the price is unknown. */
function estimatedGroupCost(restaurant: RestaurantOption, numberOfPeople: number) {
  if (!restaurant.hasPriceInfo) return 0;
  return Math.round(((restaurant.minPrice + restaurant.maxPrice) / 2) * numberOfPeople);
}

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function nextDateTimeLocal(value?: string) {
  const base = value ? new Date(value) : new Date();
  base.setHours(base.getHours() + 2);
  return toDateTimeLocal(base.toISOString());
}
