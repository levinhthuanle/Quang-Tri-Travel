"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { areaName } from "@/modules/areas/shared";
import { CoordinateField, parseCoordinate } from "./coordinate-field";
import {
  AuditLine,
  Field,
  fromNullable,
  inputClass,
  Panel,
  SaveBar,
  Toggle,
  toNullable,
  useAdminRequest,
  useDraft,
  type Status
} from "./editor-kit";
import { ImageManager } from "./image-manager";
import { ReviewPanel } from "./review-panel";
import type { AdminPlace, AreaOption } from "./types";

function toDraft(place: AdminPlace) {
  return {
    nameVi: place.nameVi,
    nameEn: fromNullable(place.nameEn),
    subtitleVi: fromNullable(place.subtitleVi),
    descriptionVi: place.descriptionVi,
    address: place.address,
    areaId: place.area.id,
    latitude: place.latitude == null ? "" : String(place.latitude),
    longitude: place.longitude == null ? "" : String(place.longitude),
    openingHoursVi: fromNullable(place.openingHoursVi),
    ticketPriceVi: fromNullable(place.ticketPriceVi),
    isActive: place.isActive
  };
}

type Draft = ReturnType<typeof toDraft>;

/** Body for PATCH /api/admin/places/{id}: only changed keys, "" -> null for optional text, coordinates as a pair. */
export function placePatch(changes: Partial<Draft>, draft: Draft) {
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (key === "latitude" || key === "longitude") continue;
    body[key] = ["nameEn", "subtitleVi", "openingHoursVi", "ticketPriceVi"].includes(key)
      ? toNullable(String(value))
      : value;
  }
  if ("latitude" in changes || "longitude" in changes) {
    body.latitude = parseCoordinate(draft.latitude);
    body.longitude = parseCoordinate(draft.longitude);
  }
  return body;
}

export function PlaceEditor({ initial, areas }: { initial: AdminPlace; areas: AreaOption[] }) {
  const t = useTranslations("admin.content");
  const locale = useLocale();
  const request = useAdminRequest();
  const [place, setPlace] = useState(initial);
  const { draft, set, changes, dirty, reset, commit } = useDraft(toDraft(initial));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });
  const edited = new Set(place.editedFields);
  const area = areas.find((option) => option.id === draft.areaId);

  async function save() {
    const body = placePatch(changes, draft);
    if (Number.isNaN(body.latitude) || Number.isNaN(body.longitude)) {
      return setStatus({ tone: "error", text: t("invalidCoordinates") });
    }
    setSaving(true);
    try {
      const next = await request<AdminPlace>(`/api/admin/places/${place.id}`, { method: "PATCH", json: body });
      setPlace(next);
      commit(toDraft(next));
      setStatus({ tone: "success", text: t("saved") });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : t("requestFailed") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-brand-strong">{t("places.eyebrow")}</p>
          <h1 className="mt-1 text-page-title text-content">{place.nameVi}</h1>
          <AuditLine editedAt={place.editedAt} editedBy={place.editedBy} locale={locale} />
        </div>
        {place.isActive ? (
          <Link
            className="text-sm font-bold text-brand-strong underline-offset-4 hover:underline"
            href={{ pathname: "/places/[slug]", params: { slug: place.slug } }}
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

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel title={t("sections.content")}>
          <Field edited={edited.has("nameVi")} label={t("fields.nameVi")}>
            <input
              className={inputClass}
              maxLength={200}
              minLength={2}
              onChange={(e) => set("nameVi", e.target.value)}
              required
              value={draft.nameVi}
            />
          </Field>
          <Field edited={edited.has("nameEn")} label={t("fields.nameEn")}>
            <input
              className={inputClass}
              maxLength={200}
              onChange={(e) => set("nameEn", e.target.value)}
              value={draft.nameEn}
            />
          </Field>
          <Field edited={edited.has("subtitleVi")} label={t("fields.subtitleVi")}>
            <input
              className={inputClass}
              maxLength={300}
              onChange={(e) => set("subtitleVi", e.target.value)}
              value={draft.subtitleVi}
            />
          </Field>
          <Field
            edited={edited.has("descriptionVi")}
            hint={t("fields.descriptionHint")}
            label={t("fields.descriptionVi")}
          >
            <textarea
              className={`${inputClass} min-h-72 py-3 leading-7`}
              maxLength={20000}
              onChange={(e) => set("descriptionVi", e.target.value)}
              value={draft.descriptionVi}
            />
          </Field>
        </Panel>

        <div className="grid content-start gap-5">
          <ReviewPanel
            flags={place.flags}
            onApproved={async () => setPlace(await request<AdminPlace>(`/api/admin/places/${place.id}`))}
            recordId={place.id}
            resource="places"
            sources={place.sources}
          />
          <Panel title={t("sections.visit")}>
            <Field
              edited={edited.has("openingHoursVi")}
              hint={t("fields.openingHoursHint")}
              label={t("fields.openingHoursVi")}
            >
              <input
                className={inputClass}
                maxLength={300}
                onChange={(e) => set("openingHoursVi", e.target.value)}
                placeholder={t("fields.openingHoursPlaceholder")}
                value={draft.openingHoursVi}
              />
            </Field>
            <Field
              edited={edited.has("ticketPriceVi")}
              hint={t("fields.ticketPriceHint")}
              label={t("fields.ticketPriceVi")}
            >
              <input
                className={inputClass}
                maxLength={300}
                onChange={(e) => set("ticketPriceVi", e.target.value)}
                placeholder={t("fields.ticketPricePlaceholder")}
                value={draft.ticketPriceVi}
              />
            </Field>
          </Panel>
          <Panel title={t("sections.location")}>
            <Field edited={edited.has("areaId")} label={t("fields.area")}>
              <select className={inputClass} onChange={(e) => set("areaId", e.target.value)} value={draft.areaId}>
                {areas.map((option) => (
                  <option key={option.id} value={option.id}>
                    {areaName(option, locale)}
                    {option.isActive ? "" : ` (${t("hiddenBadge")})`}
                  </option>
                ))}
              </select>
            </Field>
            <Field edited={edited.has("address")} label={t("fields.address")}>
              <input
                className={inputClass}
                maxLength={300}
                onChange={(e) => set("address", e.target.value)}
                value={draft.address}
              />
            </Field>
            <CoordinateField
              edited={edited.has("latitude") || edited.has("longitude")}
              fallbackCenter={area ? [area.latitude, area.longitude] : [17.1, 106.75]}
              latitude={draft.latitude}
              longitude={draft.longitude}
              onChange={(latitude, longitude) => {
                set("latitude", latitude);
                set("longitude", longitude);
              }}
            />
          </Panel>
          <Panel title={t("sections.visibility")}>
            <Toggle
              checked={draft.isActive}
              label={t("fields.isActive")}
              onChange={(value) => set("isActive", value)}
            />
            <p className="text-xs leading-5 text-content-muted">
              {t("softDeleteHint", { count: place._count.tourStops })}
            </p>
          </Panel>
        </div>
      </div>

      <SaveBar dirty={dirty} onReset={reset} onSave={save} saving={saving} status={status} />

      <ImageManager initialImages={place.images} recordId={place.id} recordName={place.nameVi} resource="places" />
    </div>
  );
}
