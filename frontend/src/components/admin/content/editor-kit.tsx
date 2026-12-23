"use client";

import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useApiErrorMessage } from "@/i18n/api-error";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { inputClass, panelClass } from "./styles";

/** Panels and fields shared by the content editors (places, stays, restaurants, areas). */

export { inputClass, panelClass };

export function Panel({
  title,
  description,
  children,
  className
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(panelClass, className)}>
      {title ? <h2 className="text-lg font-bold text-content">{title}</h2> : null}
      {description ? <p className="mt-1 text-sm leading-6 text-content-muted">{description}</p> : null}
      <div className={title || description ? "mt-4 grid gap-4" : "grid gap-4"}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  edited,
  children,
  className
}: {
  label: string;
  hint?: string;
  /** Marks fields the catalog importer will no longer overwrite. */
  edited?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations("admin.content");
  return (
    <label className={cn("grid gap-1.5 text-sm font-semibold text-content", className)}>
      <span className="flex flex-wrap items-center gap-2">
        {label}
        {edited ? (
          <span
            className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand-strong"
            title={t("editedHint")}
          >
            {t("edited")}
          </span>
        ) : null}
      </span>
      {children}
      {hint ? <span className="text-xs font-normal leading-5 text-content-muted">{hint}</span> : null}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-app border border-line bg-surface-elevated px-3 text-sm font-semibold">
      <input
        checked={checked}
        className="size-4 accent-brand"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      {label}
    </label>
  );
}

/** Text <-> nullable value: an empty input means "no value". */
export const toNullable = (value: string) => (value.trim() === "" ? null : value);
export const fromNullable = (value: string | null | undefined) => value ?? "";

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Form state for an editor: `draft` vs the last saved values; `changes()` returns only the keys that differ, so
 * PATCH bodies carry exactly what the admin changed (the backend records those in `editedFields`).
 */
export function useDraft<T extends Record<string, unknown>>(initial: T) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const set = useCallback(
    <K extends keyof T>(key: K, value: T[K]) => setDraft((current) => ({ ...current, [key]: value })),
    []
  );
  const changes = useMemo(() => {
    const out: Partial<T> = {};
    for (const key of Object.keys(draft) as Array<keyof T>) {
      if (!same(draft[key], saved[key])) out[key] = draft[key];
    }
    return out;
  }, [draft, saved]);
  const commit = useCallback((next: T) => {
    setSaved(next);
    setDraft(next);
  }, []);
  return { draft, set, changes, dirty: Object.keys(changes).length > 0, reset: () => setDraft(saved), commit };
}

export type Status = { tone: "idle" | "success" | "error"; text: string };

/** fetch() wrapper for the admin API: JSON in/out, envelope unwrapped, errors translated. */
export function useAdminRequest() {
  const describe = useApiErrorMessage();
  const t = useTranslations("admin.content");
  return useCallback(
    async <T,>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> => {
      const { json, headers, ...rest } = init;
      const response = await fetch(url, {
        ...rest,
        headers: json === undefined ? headers : { "Content-Type": "application/json", ...headers },
        body: json === undefined ? rest.body : JSON.stringify(json)
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(describe(payload, t("requestFailed")));
      return payload.data as T;
    },
    [describe, t]
  );
}

export function SaveBar({
  dirty,
  saving,
  status,
  onSave,
  onReset
}: {
  dirty: boolean;
  saving: boolean;
  status: Status;
  onSave: () => void;
  onReset: () => void;
}) {
  const t = useTranslations("admin.content");
  return (
    <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-line bg-surface-elevated/95 px-4 py-3 shadow-panel backdrop-blur">
      <p
        aria-live="polite"
        className={cn(
          "text-sm",
          status.tone === "error" ? "text-danger" : status.tone === "success" ? "text-success" : "text-content-muted"
        )}
      >
        {status.text || (dirty ? t("unsaved") : t("allSaved"))}
      </p>
      <div className="flex gap-2">
        <Button disabled={!dirty || saving} onClick={onReset} size="sm" variant="ghost">
          {t("discard")}
        </Button>
        <Button disabled={!dirty} isLoading={saving} onClick={onSave} size="sm">
          {t("save")}
        </Button>
      </div>
    </div>
  );
}

/** Edited-by line under an editor title. */
export function AuditLine({
  editedAt,
  editedBy,
  locale
}: {
  editedAt: string | null;
  editedBy?: string | null;
  locale: string;
}) {
  const t = useTranslations("admin.content");
  if (!editedAt) return <p className="text-sm text-content-muted">{t("neverEdited")}</p>;
  const when = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(editedAt.endsWith("Z") ? editedAt : `${editedAt}Z`));
  return (
    <p className="text-sm text-content-muted">
      {editedBy ? t("lastEditedBy", { when, name: editedBy }) : t("lastEdited", { when })}
    </p>
  );
}
