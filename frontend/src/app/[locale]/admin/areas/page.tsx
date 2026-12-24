import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { panelClass } from "@/components/admin/content/styles";
import type { AreaOption } from "@/components/admin/content/types";
import { Link } from "@/i18n/navigation";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";
import { requireRole } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("areas.title") };
}

export default async function AdminAreasPage() {
  await requireRole(["ADMIN"]);
  const [t, locale, areas] = await Promise.all([
    getTranslations("admin.content"),
    getLocale(),
    backend.admin.areas() as Promise<AreaOption[]>
  ]);
  return (
    <AdminContentShell>
      <header>
        <h1 className="text-page-title text-content">{t("areas.title")}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-content-muted">{t("areas.intro")}</p>
      </header>
      <ul className={`${panelClass} grid gap-2 sm:grid-cols-2`}>
        {areas.map((area) => (
          <li key={area.id}>
            <Link
              className="flex items-center justify-between gap-3 rounded-[20px] border border-line/70 bg-surface-elevated/80 px-4 py-3 transition hover:border-brand"
              href={{ pathname: "/admin/areas/[id]", params: { id: area.id } }}
            >
              <span className="font-bold">{areaName(area, locale)}</span>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${area.isActive ? "bg-success/10 text-success" : "bg-surface-muted text-content-muted"}`}
              >
                {area.isActive ? t("list.active") : t("list.hidden")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </AdminContentShell>
  );
}
