"use client";

import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useAdminRequest, type Status } from "./editor-kit";

/**
 * Bulk review of admin list rows: row checkboxes, "select page", a sticky action bar (publish / hide / approve) and
 * "publish every filtered result" (POST /api/admin/{resource}/bulk, backend content.bulk_update).
 */

export type BulkResource = "places" | "restaurants" | "stays";
export type BulkAction = "publish" | "hide" | "approve";
export type BulkFilters = { q: string; areaId: string; active: string; review: string; source: string };
export type BulkResult = { updated: number; matched: number; skipped: { id: string; name: string; reason: string }[] };

type Selection = {
  selected: Set<string>;
  toggle: (id: string, on: boolean) => void;
  setMany: (ids: string[], on: boolean) => void;
};

const SelectionContext = createContext<Selection | null>(null);

function useSelection() {
  const value = useContext(SelectionContext);
  if (!value) throw new Error("Bulk controls must be inside <BulkSelection>.");
  return value;
}

/** Body of a bulk request that targets every record matching the list filters. */
export function allMatchingBody(action: BulkAction, filters: BulkFilters) {
  const body: Record<string, unknown> = { action, allMatching: true };
  if (filters.q) body.q = filters.q;
  if (filters.areaId) body.areaId = filters.areaId;
  if (filters.active) body.active = filters.active === "true";
  if (filters.review) body.review = filters.review;
  if (filters.source) body.source = filters.source;
  return body;
}

function useBulkRequest(resource: BulkResource) {
  const request = useAdminRequest();
  return useCallback(
    (body: Record<string, unknown>) =>
      request<BulkResult>(`/api/admin/${resource}/bulk`, { method: "POST", json: body }),
    [request, resource]
  );
}

export function BulkSelection({
  resource,
  filters,
  total,
  pageIds,
  children
}: {
  resource: BulkResource;
  filters: BulkFilters;
  total: number;
  pageIds: string[];
  children: ReactNode;
}) {
  const t = useTranslations("admin.content.bulk");
  const router = useRouter();
  const send = useBulkRequest(resource);
  const [picked, setSelected] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<BulkAction | "all" | null>(null);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });
  const dialog = useRef<HTMLDialogElement>(null);

  // Only rows shown on the current page count (after paging or filtering, older picks are ignored).
  const pageKey = pageIds.join(",");
  const selected = useMemo(() => {
    const shown = new Set(pageKey ? pageKey.split(",") : []);
    return new Set([...picked].filter((id) => shown.has(id)));
  }, [picked, pageKey]);

  const selection = useMemo<Selection>(
    () => ({
      selected,
      toggle: (id, on) =>
        setSelected((current) => {
          const next = new Set(current);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        }),
      setMany: (ids, on) =>
        setSelected((current) => {
          const next = new Set(current);
          for (const id of ids) {
            if (on) next.add(id);
            else next.delete(id);
          }
          return next;
        })
    }),
    [selected]
  );

  async function run(kind: BulkAction | "all", body: Record<string, unknown>) {
    setBusy(kind);
    setStatus({ tone: "idle", text: "" });
    try {
      const result = await send(body);
      const skipped = result.skipped.length ? ` ${t("skipped", { count: result.skipped.length })}` : "";
      setStatus({ tone: "success", text: `${t("done", { count: result.updated })}${skipped}` });
      setSelected(new Set());
      router.refresh();
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : t("failed") });
    } finally {
      setBusy(null);
    }
  }

  const act = (action: BulkAction) => run(action, { action, ids: [...selected] });
  const publishAll = () => {
    dialog.current?.close();
    void run("all", allMatchingBody("publish", filters));
  };
  const showPublishAll = total > 0 && filters.active !== "true";

  return (
    <SelectionContext.Provider value={selection}>
      {pageIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SelectPage ids={pageIds} />
          {showPublishAll ? (
            <Button disabled={busy !== null} onClick={() => dialog.current?.showModal()} size="sm" variant="outline">
              {t("publishAll", { count: total })}
            </Button>
          ) : null}
        </div>
      ) : null}

      {children}

      {selected.size > 0 || status.text ? (
        <div
          aria-label={t("label")}
          className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-line bg-surface-elevated/95 px-4 py-3 shadow-panel backdrop-blur"
          role="region"
        >
          <p
            aria-live="polite"
            className={cn(
              "text-sm",
              status.tone === "error" ? "text-danger" : status.tone === "success" ? "text-success" : "text-content"
            )}
          >
            {selected.size > 0 ? (
              <span className="font-semibold text-content">{t("selected", { count: selected.size })}</span>
            ) : null}
            {selected.size > 0 && status.text ? " · " : ""}
            {status.text}
          </p>
          <div className="flex flex-wrap gap-2">
            {selected.size > 0 ? (
              <>
                <Button disabled={busy !== null} onClick={() => setSelected(new Set())} size="sm" variant="ghost">
                  {t("clear")}
                </Button>
                <Button
                  disabled={busy !== null && busy !== "hide"}
                  isLoading={busy === "hide"}
                  onClick={() => act("hide")}
                  size="sm"
                  variant="outline"
                >
                  {t("hide")}
                </Button>
                <Button
                  disabled={busy !== null && busy !== "approve"}
                  isLoading={busy === "approve"}
                  onClick={() => act("approve")}
                  size="sm"
                  variant="outline"
                >
                  {t("approve")}
                </Button>
                <Button
                  disabled={busy !== null && busy !== "publish"}
                  isLoading={busy === "publish"}
                  onClick={() => act("publish")}
                  size="sm"
                >
                  {t("publish")}
                </Button>
              </>
            ) : (
              <Button onClick={() => setStatus({ tone: "idle", text: "" })} size="sm" variant="ghost">
                {t("dismiss")}
              </Button>
            )}
          </div>
        </div>
      ) : null}

      <dialog
        aria-labelledby="bulk-publish-all-title"
        className="m-auto w-[min(92vw,460px)] rounded-[24px] bg-surface-elevated p-6 text-content shadow-panel backdrop:bg-black/40"
        ref={dialog}
      >
        <h2 className="text-lg font-bold" id="bulk-publish-all-title">
          {t("confirmTitle", { count: total })}
        </h2>
        <p className="mt-2 text-sm leading-6 text-content-muted">{t("confirmBody")}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => dialog.current?.close()} size="sm" variant="ghost">
            {t("cancel")}
          </Button>
          <Button isLoading={busy === "all"} onClick={publishAll} size="sm">
            {t("confirm", { count: total })}
          </Button>
        </div>
      </dialog>
    </SelectionContext.Provider>
  );
}

function SelectPage({ ids }: { ids: string[] }) {
  const t = useTranslations("admin.content.bulk");
  const { selected, setMany } = useSelection();
  const ref = useRef<HTMLInputElement>(null);
  const count = ids.filter((id) => selected.has(id)).length;
  const all = count === ids.length;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = count > 0 && !all;
  }, [count, all]);
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-semibold text-content">
      <input
        checked={all}
        className="size-4 accent-brand"
        onChange={(event) => setMany(ids, event.target.checked)}
        ref={ref}
        type="checkbox"
      />
      {t("selectPage", { count: ids.length })}
    </label>
  );
}

export function RowCheckbox({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.content.bulk");
  const { selected, toggle } = useSelection();
  return (
    <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-app hover:bg-surface-muted">
      <input
        aria-label={t("selectRow", { name })}
        checked={selected.has(id)}
        className="size-4 accent-brand"
        onChange={(event) => toggle(id, event.target.checked)}
        type="checkbox"
      />
    </label>
  );
}

/** "Approved" for one record (drops `needs_review`, visibility unchanged); used by the editors' review panel. */
export function useApproveRecord(resource: BulkResource) {
  const send = useBulkRequest(resource);
  return useCallback((id: string) => send({ action: "approve", ids: [id] }), [send]);
}
