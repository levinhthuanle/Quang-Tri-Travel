"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AppImage } from "@/components/common/app-image";
import {
  Field,
  fromNullable,
  inputClass,
  Panel,
  SaveBar,
  toNullable,
  useAdminRequest,
  useDraft,
  type Status
} from "./editor-kit";
import type { AdminArea } from "./types";

const NULLABLE = ["nameEn", "summaryEn", "descriptionVi", "descriptionEn", "coverImageCredit"];

function toDraft(area: AdminArea) {
  return {
    nameVi: area.nameVi,
    nameEn: fromNullable(area.nameEn),
    summaryVi: area.summaryVi,
    summaryEn: fromNullable(area.summaryEn),
    descriptionVi: fromNullable(area.descriptionVi),
    descriptionEn: fromNullable(area.descriptionEn),
    coverImageAlt: area.coverImageAlt,
    coverImageCredit: fromNullable(area.coverImageCredit)
  };
}

type Key = keyof ReturnType<typeof toDraft>;

/** Areas: text only (Vietnamese + English). Cover photos, coordinates and visibility stay with the seed data. */
export function AreaEditor({ initial }: { initial: AdminArea }) {
  const t = useTranslations("admin.content");
  const request = useAdminRequest();
  const [area, setArea] = useState(initial);
  const { draft, set, changes, dirty, reset, commit } = useDraft(toDraft(initial));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });

  async function save() {
    const body = Object.fromEntries(
      Object.entries(changes).map(([key, value]) => [key, NULLABLE.includes(key) ? toNullable(String(value)) : value])
    );
    setSaving(true);
    try {
      const next = await request<AdminArea>(`/api/admin/areas/${area.id}`, { method: "PATCH", json: body });
      setArea(next);
      commit(toDraft(next));
      setStatus({ tone: "success", text: t("saved") });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : t("requestFailed") });
    } finally {
      setSaving(false);
    }
  }

  const field = (key: Key, max: number, rows = 0) => (
    <Field label={t(`areas.fields.${key}`)}>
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
      <header>
        <p className="text-sm font-semibold text-brand-strong">{t("areas.eyebrow")}</p>
        <h1 className="mt-1 text-page-title text-content">{area.nameVi}</h1>
        <p className="text-sm text-content-muted">{t("areas.textOnly")}</p>
      </header>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("areas.vietnamese")}>
          {field("nameVi", 200)}
          {field("summaryVi", 600, 3)}
          {field("descriptionVi", 20000, 8)}
        </Panel>
        <Panel title={t("areas.english")}>
          {field("nameEn", 200)}
          {field("summaryEn", 600, 3)}
          {field("descriptionEn", 20000, 8)}
        </Panel>
      </div>
      <Panel title={t("areas.cover")}>
        <div className="grid gap-4 md:grid-cols-[280px_1fr]">
          <AppImage
            alt={draft.coverImageAlt}
            className="aspect-[4/3] rounded-[20px]"
            sizes="280px"
            src={area.coverImageUrl}
          />
          <div className="grid content-start gap-4">
            {field("coverImageAlt", 300)}
            {field("coverImageCredit", 300)}
          </div>
        </div>
      </Panel>
      <SaveBar dirty={dirty} onReset={reset} onSave={save} saving={saving} status={status} />
    </div>
  );
}
