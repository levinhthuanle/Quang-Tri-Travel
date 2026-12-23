"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { areaName } from "@/modules/areas/shared";
import { Field, inputClass, panelClass, useAdminRequest } from "./editor-kit";
import type { AreaOption } from "./types";

type Resource = "places" | "stays" | "restaurants";

/**
 * Minimal "new record" form: name + area (restaurants also need an address and a type); everything else is filled in
 * on the edit page it opens. New restaurants start without price info and at the area's center point.
 */
export function CreateRecord({
  resource,
  areas,
  restaurantTypes = []
}: {
  resource: Resource;
  areas: AreaOption[];
  restaurantTypes?: string[];
}) {
  const t = useTranslations("admin.content");
  const tEnums = useTranslations("enums");
  const locale = useLocale();
  const router = useRouter();
  const request = useAdminRequest();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const areaId = String(form.get("areaId") ?? "");
    const area = areas.find((option) => option.id === areaId);
    const body =
      resource === "places"
        ? { nameVi: name, areaId, isActive: false }
        : resource === "stays"
          ? { name, areaId, isActive: false }
          : {
              name,
              areaId,
              address: String(form.get("address") ?? "").trim(),
              type: String(form.get("type") ?? "LOCAL_EATERY"),
              description: t("create.placeholderDescription"),
              latitude: area?.latitude ?? 17.1,
              longitude: area?.longitude ?? 106.75,
              priceRange: "MODERATE",
              minPrice: 0,
              maxPrice: 0,
              hasPriceInfo: false,
              isActive: false
            };
    setBusy(true);
    setError("");
    try {
      const created = await request<{ id: string }>(`/api/admin/${resource}`, { method: "POST", json: body });
      router.push({ pathname: `/admin/${resource}/[id]`, params: { id: created.id } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("requestFailed"));
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden className="size-4" />
        {t(`create.${resource}`)}
      </Button>
    );
  }

  return (
    <form className={`${panelClass} grid gap-4`} onSubmit={submit}>
      <h2 className="text-lg font-bold">{t(`create.${resource}`)}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t(resource === "places" ? "fields.nameVi" : "fields.name")}>
          <input
            autoFocus
            className={inputClass}
            maxLength={resource === "restaurants" ? 120 : 200}
            minLength={2}
            name="name"
            required
          />
        </Field>
        <Field label={t("fields.area")}>
          <select className={inputClass} name="areaId" required>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {areaName(area, locale)}
              </option>
            ))}
          </select>
        </Field>
        {resource === "restaurants" ? (
          <>
            <Field label={t("fields.address")}>
              <input className={inputClass} maxLength={220} minLength={5} name="address" required />
            </Field>
            <Field label={t("fields.type")}>
              <select className={inputClass} name="type">
                {restaurantTypes.map((type) => (
                  <option key={type} value={type}>
                    {tEnums(`restaurantType.${type as "LOCAL_EATERY"}`)}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : null}
      </div>
      <p className="text-xs text-content-muted">{t("create.hint")}</p>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-2">
        <Button isLoading={busy} type="submit">
          {t("create.submit")}
        </Button>
        <Button onClick={() => setOpen(false)} variant="ghost">
          {t("discard")}
        </Button>
      </div>
    </form>
  );
}
