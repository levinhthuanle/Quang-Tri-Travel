"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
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
import type { AdminStay, AreaOption, StayService } from "./types";

const SERVICES: StayService[] = ["lodging", "dining"];

function toDraft(stay: AdminStay) {
  return {
    name: stay.name,
    address: stay.address,
    areaId: stay.area.id,
    phones: stay.phones.join("\n"),
    services: [...stay.services].sort(),
    latitude: stay.latitude == null ? "" : String(stay.latitude),
    longitude: stay.longitude == null ? "" : String(stay.longitude),
    isActive: stay.isActive
  };
}

export const parsePhones = (text: string) =>
  text
    .split(/[\n,;]/)
    .map((phone) => phone.trim())
    .filter(Boolean);

export function StayEditor({ initial, areas }: { initial: AdminStay; areas: AreaOption[] }) {
  const t = useTranslations("admin.content");
  const locale = useLocale();
  const request = useAdminRequest();
  const [stay, setStay] = useState(initial);
  const { draft, set, changes, dirty, reset, commit } = useDraft(toDraft(initial));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });
  const edited = new Set(stay.editedFields);
  const area = areas.find((option) => option.id === draft.areaId);

  async function save() {
    const body: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(changes)) {
      if (key === "latitude" || key === "longitude") continue;
      body[key] = key === "phones" ? parsePhones(String(value)) : value;
    }
    if ("latitude" in changes || "longitude" in changes) {
      body.latitude = parseCoordinate(draft.latitude);
      body.longitude = parseCoordinate(draft.longitude);
      if (Number.isNaN(body.latitude) || Number.isNaN(body.longitude)) {
        return setStatus({ tone: "error", text: t("invalidCoordinates") });
      }
    }
    if (draft.services.length === 0) return setStatus({ tone: "error", text: t("stays.needService") });
    setSaving(true);
    try {
      const next = await request<AdminStay>(`/api/admin/stays/${stay.id}`, { method: "PATCH", json: body });
      setStay(next);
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
          <p className="text-sm font-semibold text-brand-strong">{t("stays.eyebrow")}</p>
          <h1 className="mt-1 text-page-title text-content">{stay.name}</h1>
          <AuditLine editedAt={stay.editedAt} editedBy={stay.editedBy} locale={locale} />
        </div>
        {stay.restaurant ? (
          <Link
            className="text-sm font-bold text-brand-strong underline-offset-4 hover:underline"
            href={{ pathname: "/admin/restaurants/[id]", params: { id: stay.restaurant.id } }}
          >
            {t("stays.linkedRestaurant", { name: stay.restaurant.name })}
          </Link>
        ) : null}
      </header>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("sections.content")}>
          <Field edited={edited.has("name")} label={t("fields.name")}>
            <input
              className={inputClass}
              maxLength={200}
              minLength={2}
              onChange={(e) => set("name", e.target.value)}
              required
              value={draft.name}
            />
          </Field>
          <Field edited={edited.has("phones")} hint={t("fields.phonesHint")} label={t("fields.phones")}>
            <textarea
              className={`${inputClass} min-h-20 py-3`}
              onChange={(e) => set("phones", e.target.value)}
              value={draft.phones}
            />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-semibold">{t("fields.services")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SERVICES.map((service) => (
                <Toggle
                  checked={draft.services.includes(service)}
                  key={service}
                  label={t(`stays.service.${service}`)}
                  onChange={(on) =>
                    set(
                      "services",
                      on ? [...draft.services, service].sort() : draft.services.filter((s) => s !== service)
                    )
                  }
                />
              ))}
            </div>
          </fieldset>
          <Toggle checked={draft.isActive} label={t("fields.isActive")} onChange={(value) => set("isActive", value)} />
          <p className="text-xs leading-5 text-content-muted">{t("softDeleteHintShort")}</p>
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
          <Field edited={edited.has("address")} label={t("fields.address")}>
            <input
              className={inputClass}
              maxLength={300}
              onChange={(e) => set("address", e.target.value)}
              value={draft.address}
            />
          </Field>
          <CoordinateField
            edited={edited.has("latitude")}
            fallbackCenter={area ? [area.latitude, area.longitude] : [17.1, 106.75]}
            latitude={draft.latitude}
            longitude={draft.longitude}
            onChange={(latitude, longitude) => {
              set("latitude", latitude);
              set("longitude", longitude);
            }}
          />
        </Panel>
      </div>

      <ReviewPanel
        flags={stay.flags}
        onApproved={async () => setStay(await request<AdminStay>(`/api/admin/stays/${stay.id}`))}
        recordId={stay.id}
        resource="stays"
        sources={stay.sources}
      />

      <SaveBar dirty={dirty} onReset={reset} onSave={save} saving={saving} status={status} />

      <ImageManager initialImages={stay.images} recordId={stay.id} recordName={stay.name} resource="stays" />
    </div>
  );
}
