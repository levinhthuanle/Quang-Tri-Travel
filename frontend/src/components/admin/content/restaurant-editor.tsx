"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { PriceRange, RestaurantType } from "@/lib/domain";
import { areaName } from "@/modules/areas/shared";
import { CoordinateField, parseCoordinate } from "./coordinate-field";
import {
  AuditLine,
  Field,
  inputClass,
  Panel,
  SaveBar,
  Toggle,
  useAdminRequest,
  useDraft,
  type Status
} from "./editor-kit";
import { ImageManager } from "./image-manager";
import { ReviewPanel } from "./review-panel";
import type { AdminEnums, AdminRestaurant, AreaOption } from "./types";

function toDraft(r: AdminRestaurant) {
  return {
    name: r.name,
    description: r.description,
    culturalStory: r.culturalStory,
    eatingTips: r.eatingTips,
    address: r.address,
    areaId: r.area.id,
    latitude: String(r.latitude),
    longitude: String(r.longitude),
    phone: r.phone ?? "",
    type: r.type,
    priceRange: r.priceRange,
    hasPriceInfo: r.hasPriceInfo,
    minPrice: String(r.minPrice),
    maxPrice: String(r.maxPrice),
    averageMealMinutes: String(r.averageMealMinutes),
    isVegetarianFriendly: r.isVegetarianFriendly,
    isSpicy: r.isSpicy,
    isActive: r.isActive
  };
}

const NUMBERS = ["minPrice", "maxPrice", "averageMealMinutes"];

export function RestaurantEditor({
  initial,
  areas,
  enums
}: {
  initial: AdminRestaurant;
  areas: AreaOption[];
  enums: AdminEnums;
}) {
  const t = useTranslations("admin.content");
  const tEnums = useTranslations("enums");
  const locale = useLocale();
  const request = useAdminRequest();
  const [restaurant, setRestaurant] = useState(initial);
  const { draft, set, changes, dirty, reset, commit } = useDraft(toDraft(initial));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });
  const edited = new Set(restaurant.editedFields);
  const area = areas.find((option) => option.id === draft.areaId);

  async function save() {
    const body: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(changes)) {
      if (key === "latitude" || key === "longitude") continue;
      body[key] = NUMBERS.includes(key) ? Number(value) : value;
    }
    if ("latitude" in changes || "longitude" in changes) {
      const latitude = parseCoordinate(draft.latitude);
      const longitude = parseCoordinate(draft.longitude);
      if (latitude == null || longitude == null || Number.isNaN(latitude) || Number.isNaN(longitude)) {
        return setStatus({ tone: "error", text: t("restaurants.coordinatesRequired") });
      }
      Object.assign(body, { latitude, longitude });
    }
    if (NUMBERS.some((key) => key in body && !Number.isInteger(body[key]))) {
      return setStatus({ tone: "error", text: t("restaurants.invalidNumber") });
    }
    setSaving(true);
    try {
      const next = await request<AdminRestaurant>(`/api/admin/restaurants/${restaurant.id}`, {
        method: "PATCH",
        json: body
      });
      setRestaurant(next);
      commit(toDraft(next));
      setStatus({ tone: "success", text: t("saved") });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : t("requestFailed") });
    } finally {
      setSaving(false);
    }
  }

  const text = (
    key: "name" | "description" | "culturalStory" | "eatingTips" | "address" | "phone",
    max: number,
    rows = 0
  ) => (
    <Field edited={edited.has(key)} label={t(`fields.${key}`)}>
      {rows ? (
        <textarea
          className={`${inputClass} py-3 leading-7`}
          maxLength={max}
          onChange={(e) => set(key, e.target.value)}
          rows={rows}
          value={draft[key]}
        />
      ) : (
        <input className={inputClass} maxLength={max} onChange={(e) => set(key, e.target.value)} value={draft[key]} />
      )}
    </Field>
  );

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-brand-strong">{t("restaurants.eyebrow")}</p>
          <h1 className="mt-1 text-page-title text-content">{restaurant.name}</h1>
          <AuditLine editedAt={restaurant.editedAt} locale={locale} />
        </div>
        {restaurant.isActive ? (
          <Link
            className="text-sm font-bold text-brand-strong underline-offset-4 hover:underline"
            href={{ pathname: "/restaurants/[slug]", params: { slug: restaurant.slug } }}
            target="_blank"
          >
            {t("viewPublic")}
          </Link>
        ) : (
          <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-semibold text-content-muted">
            {t("hiddenBadge")}
          </span>
        )}
      </header>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel title={t("sections.content")}>
          {text("name", 120)}
          {text("description", 600, 4)}
          {text("culturalStory", 800, 4)}
          {text("eatingTips", 500, 3)}
          <p className="text-xs leading-5 text-content-muted">{t("restaurants.textHint")}</p>
        </Panel>

        <div className="grid content-start gap-5">
          <ReviewPanel
            flags={restaurant.flags}
            onApproved={async () =>
              setRestaurant(await request<AdminRestaurant>(`/api/admin/restaurants/${restaurant.id}`))
            }
            recordId={restaurant.id}
            resource="restaurants"
            sources={restaurant.sources}
          />
          <Panel title={t("sections.details")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field edited={edited.has("type")} label={t("fields.type")}>
                <select className={inputClass} onChange={(e) => set("type", e.target.value)} value={draft.type}>
                  {enums.restaurantTypes.map((type) => (
                    <option key={type} value={type}>
                      {tEnums(`restaurantType.${type as RestaurantType}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field edited={edited.has("averageMealMinutes")} label={t("fields.averageMealMinutes")}>
                <input
                  className={inputClass}
                  max={180}
                  min={15}
                  onChange={(e) => set("averageMealMinutes", e.target.value)}
                  type="number"
                  value={draft.averageMealMinutes}
                />
              </Field>
            </div>
            {text("phone", 120)}
            <Toggle
              checked={draft.hasPriceInfo}
              label={t("fields.hasPriceInfo")}
              onChange={(value) => set("hasPriceInfo", value)}
            />
            {draft.hasPriceInfo ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field edited={edited.has("minPrice")} label={t("fields.minPrice")}>
                  <input
                    className={inputClass}
                    min={0}
                    onChange={(e) => set("minPrice", e.target.value)}
                    step={1000}
                    type="number"
                    value={draft.minPrice}
                  />
                </Field>
                <Field edited={edited.has("maxPrice")} label={t("fields.maxPrice")}>
                  <input
                    className={inputClass}
                    min={0}
                    onChange={(e) => set("maxPrice", e.target.value)}
                    step={1000}
                    type="number"
                    value={draft.maxPrice}
                  />
                </Field>
                <Field edited={edited.has("priceRange")} label={t("fields.priceRange")}>
                  <select
                    className={inputClass}
                    onChange={(e) => set("priceRange", e.target.value)}
                    value={draft.priceRange}
                  >
                    {enums.priceRanges.map((range) => (
                      <option key={range} value={range}>
                        {tEnums(`priceRange.${range as PriceRange}`)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            ) : (
              <p className="text-xs leading-5 text-content-muted">{t("restaurants.noPriceHint")}</p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <Toggle
                checked={draft.isVegetarianFriendly}
                label={t("fields.isVegetarianFriendly")}
                onChange={(value) => set("isVegetarianFriendly", value)}
              />
              <Toggle checked={draft.isSpicy} label={t("fields.isSpicy")} onChange={(value) => set("isSpicy", value)} />
            </div>
          </Panel>
          <Panel title={t("sections.location")}>
            <Field edited={edited.has("areaId")} label={t("fields.area")}>
              <select className={inputClass} onChange={(e) => set("areaId", e.target.value)} value={draft.areaId}>
                {areas.map((option) => (
                  <option key={option.id} value={option.id}>
                    {areaName(option, locale)}
                  </option>
                ))}
              </select>
            </Field>
            {text("address", 220)}
            <CoordinateField
              edited={edited.has("latitude")}
              fallbackCenter={area ? [area.latitude, area.longitude] : [17.1, 106.75]}
              latitude={draft.latitude}
              longitude={draft.longitude}
              onChange={(latitude, longitude) => {
                set("latitude", latitude);
                set("longitude", longitude);
              }}
              required
            />
          </Panel>
          <Panel title={t("sections.visibility")}>
            <Toggle
              checked={draft.isActive}
              label={t("fields.isActive")}
              onChange={(value) => set("isActive", value)}
            />
            <p className="text-xs leading-5 text-content-muted">
              {t("restaurants.usage", {
                reviews: restaurant._count.reviews,
                favorites: restaurant._count.favorites,
                stops: restaurant._count.tourStops
              })}
            </p>
          </Panel>
        </div>
      </div>

      <SaveBar dirty={dirty} onReset={reset} onSave={save} saving={saving} status={status} />

      <ImageManager
        initialImages={restaurant.images}
        recordId={restaurant.id}
        recordName={restaurant.name}
        resource="restaurants"
      />
    </div>
  );
}
