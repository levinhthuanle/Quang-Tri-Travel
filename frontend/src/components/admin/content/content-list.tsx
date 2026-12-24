import { getLocale, getTranslations } from "next-intl/server";
import { AppImage } from "@/components/common/app-image";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { areaName } from "@/modules/areas/shared";
import { BulkSelection, RowCheckbox, type BulkResource } from "./bulk-actions";
import { NEEDS_REVIEW, SOURCE_FILTERS, flagBadges, sourceName, toneClass } from "./review-flags";
import { inputClass, panelClass } from "./styles";
import type { AreaOption, AreaRef, Pagination } from "./types";

export type ContentRow = {
  id: string;
  name: string;
  detail: string;
  area: AreaRef;
  isActive: boolean;
  edited: boolean;
  image: { url: string; alt: string } | null;
  badges: string[];
  /** Review flags of imported records (needs_review, source:..., coords_unverified). */
  flags: string[];
};

export type ListFilters = { q: string; areaId: string; active: string; review: string; source: string; page: number };

type ListPath = "/admin/places" | "/admin/restaurants" | "/admin/stays";

export function readFilters(params: Record<string, string | string[] | undefined>): ListFilters {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const page = Number.parseInt(one("page"), 10);
  const active = one("active");
  const source = one("source");
  return {
    q: one("q").slice(0, 100),
    areaId: one("areaId"),
    active: active === "true" || active === "false" ? active : "",
    review: one("review") === NEEDS_REVIEW ? NEEDS_REVIEW : "",
    source: /^[a-z0-9_.-]{1,40}$/.test(source) ? source : "",
    page: page > 0 ? page : 1
  };
}

/**
 * Server-rendered list with a GET filter form (search, area, status, review, source), pagination links and bulk
 * review controls (row checkboxes + action bar, bulk-actions.tsx).
 */
export async function ContentList({
  pathname,
  rows,
  pagination,
  filters,
  areas
}: {
  pathname: ListPath;
  rows: ContentRow[];
  pagination: Pagination;
  filters: ListFilters;
  areas: AreaOption[];
}) {
  const [t, locale] = await Promise.all([getTranslations("admin.content"), getLocale()]);
  const detailPath = `${pathname}/[id]` as const;
  const resource = pathname.slice("/admin/".length) as BulkResource;
  const sources: readonly string[] = SOURCE_FILTERS[resource];
  const query = (page: number) =>
    Object.fromEntries(
      Object.entries({
        q: filters.q,
        areaId: filters.areaId,
        active: filters.active,
        review: filters.review,
        source: filters.source,
        page: page > 1 ? String(page) : ""
      }).filter(([, v]) => v)
    );

  return (
    <section className={`${panelClass} grid gap-4`}>
      <form
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_190px_160px_190px_auto_auto]"
        role="search"
      >
        <input
          aria-label={t("list.search")}
          className={inputClass}
          defaultValue={filters.q}
          name="q"
          placeholder={t("list.searchPlaceholder")}
          type="search"
        />
        <select aria-label={t("fields.area")} className={inputClass} defaultValue={filters.areaId} name="areaId">
          <option value="">{t("list.allAreas")}</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {areaName(area, locale)}
            </option>
          ))}
        </select>
        <select aria-label={t("list.status")} className={inputClass} defaultValue={filters.active} name="active">
          <option value="">{t("list.allStatuses")}</option>
          <option value="true">{t("list.active")}</option>
          <option value="false">{t("list.hidden")}</option>
        </select>
        <select aria-label={t("list.review")} className={inputClass} defaultValue={filters.review} name="review">
          <option value="">{t("list.allReview")}</option>
          <option value={NEEDS_REVIEW}>{t("list.needsReview")}</option>
        </select>
        {sources.length > 0 || filters.source ? (
          <select aria-label={t("list.source")} className={inputClass} defaultValue={filters.source} name="source">
            <option value="">{t("list.allSources")}</option>
            {[...new Set([...sources, ...(filters.source ? [filters.source] : [])])].map((source) => (
              <option key={source} value={source}>
                {sourceName(source)}
              </option>
            ))}
          </select>
        ) : null}
        <button
          className="min-h-11 rounded-app bg-brand px-4 text-sm font-semibold text-content-inverse hover:bg-brand-strong"
          type="submit"
        >
          {t("list.apply")}
        </button>
      </form>

      <p className="text-sm text-content-muted">{t("list.total", { count: pagination.total })}</p>

      <BulkSelection filters={filters} pageIds={rows.map((row) => row.id)} resource={resource} total={pagination.total}>
        {rows.length === 0 ? (
          <p className="rounded-app bg-surface-muted/60 px-4 py-8 text-center text-sm text-content-muted">
            {t("list.empty")}
          </p>
        ) : (
          <ul className="grid gap-2">
            {rows.map((row) => (
              <li className="flex items-center gap-1" key={row.id}>
                <RowCheckbox id={row.id} name={row.name} />
                <Link
                  className="grid min-w-0 flex-1 grid-cols-[72px_1fr] items-center gap-4 rounded-[20px] border border-line/70 bg-surface-elevated/80 p-2 pr-4 transition hover:border-brand hover:shadow-sm md:grid-cols-[88px_1fr_auto]"
                  href={{ pathname: detailPath, params: { id: row.id } }}
                >
                  <AppImage
                    alt={row.image?.alt ?? row.name}
                    className="aspect-square rounded-[14px]"
                    fallback={
                      <span className="flex aspect-square items-center justify-center rounded-[14px] bg-surface-muted text-xs text-content-muted">
                        {t("list.noPhoto")}
                      </span>
                    }
                    sizes="88px"
                    src={row.image?.url}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-content">{row.name}</p>
                    <p className="truncate text-sm text-content-muted">
                      {areaName(row.area, locale)}
                      {row.detail ? ` · ${row.detail}` : ""}
                    </p>
                    {row.badges.length > 0 || row.flags.length > 0 ? (
                      <p className="mt-1 flex flex-wrap gap-1.5">
                        {flagBadges(row.flags).map((badge) => (
                          <span
                            className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", toneClass[badge.tone])}
                            key={badge.flag}
                          >
                            {badge.message ? t(`flags.${badge.message}`, badge.values) : badge.flag}
                          </span>
                        ))}
                        {row.badges.map((badge) => (
                          <span
                            className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-content-muted"
                            key={badge}
                          >
                            {badge}
                          </span>
                        ))}
                      </p>
                    ) : null}
                  </div>
                  <div className="col-span-2 flex gap-1.5 md:col-span-1 md:justify-end">
                    {row.edited ? (
                      <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand-strong">
                        {t("edited")}
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.isActive ? "bg-success/10 text-success" : "bg-surface-muted text-content-muted"}`}
                    >
                      {row.isActive ? t("list.active") : t("list.hidden")}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </BulkSelection>

      {pagination.totalPages > 1 ? (
        <nav aria-label={t("list.pagination")} className="flex items-center justify-between gap-3 text-sm">
          {pagination.page > 1 ? (
            <Link className="font-semibold text-brand-strong" href={{ pathname, query: query(pagination.page - 1) }}>
              {t("list.previous")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-content-muted">
            {t("list.page", { page: pagination.page, total: pagination.totalPages })}
          </span>
          {pagination.page < pagination.totalPages ? (
            <Link className="font-semibold text-brand-strong" href={{ pathname, query: query(pagination.page + 1) }}>
              {t("list.next")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}
