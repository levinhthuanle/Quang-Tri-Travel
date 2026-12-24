import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { ContentList, readFilters } from "@/components/admin/content/content-list";
import { CreateRecord } from "@/components/admin/content/create-record";
import type { AdminStaySummary, AreaOption, Page } from "@/components/admin/content/types";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("stays.title") };
}

export default async function AdminStaysPage({ searchParams }: Props) {
  await requireRole(["ADMIN"]);
  const filters = readFilters(await searchParams);
  const [t, page, areas] = await Promise.all([
    getTranslations("admin.content"),
    backend.admin.content.list<Page<AdminStaySummary>>("stays", { ...filters, limit: 30 }),
    backend.admin.areas() as Promise<AreaOption[]>
  ]);
  const rows = page.items.map((stay) => ({
    id: stay.id,
    name: stay.name,
    detail: [stay.address, ...stay.phones].filter(Boolean).join(" · "),
    area: stay.area,
    isActive: stay.isActive,
    edited: stay.edited,
    image: stay.image,
    flags: stay.flags,
    badges: [
      t("list.photos", { count: stay.imageCount }),
      ...stay.services.map((service) => t(`stays.service.${service}`)),
      ...(stay.hasCoordinates ? [] : [t("list.noCoordinates")])
    ]
  }));
  return (
    <AdminContentShell>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page-title text-content">{t("stays.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-content-muted">{t("stays.intro")}</p>
        </div>
        <CreateRecord areas={areas} resource="stays" />
      </header>
      <ContentList areas={areas} filters={filters} pagination={page.pagination} pathname="/admin/stays" rows={rows} />
    </AdminContentShell>
  );
}
