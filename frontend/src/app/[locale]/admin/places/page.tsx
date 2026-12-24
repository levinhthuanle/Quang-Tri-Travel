import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { ContentList, readFilters } from "@/components/admin/content/content-list";
import { CreateRecord } from "@/components/admin/content/create-record";
import type { AdminPlaceSummary, AreaOption, Page } from "@/components/admin/content/types";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("places.title") };
}

export default async function AdminPlacesPage({ searchParams }: Props) {
  await requireRole(["ADMIN"]);
  const filters = readFilters(await searchParams);
  const [t, page, areas] = await Promise.all([
    getTranslations("admin.content"),
    backend.admin.content.list<Page<AdminPlaceSummary>>("places", { ...filters, limit: 30 }),
    backend.admin.areas() as Promise<AreaOption[]>
  ]);
  const rows = page.items.map((place) => ({
    id: place.id,
    name: place.nameVi,
    detail: place.subtitleVi || place.address,
    area: place.area,
    isActive: place.isActive,
    edited: place.edited,
    image: place.image,
    flags: place.flags,
    badges: [
      t("list.photos", { count: place.imageCount }),
      ...(place.hasCoordinates ? [] : [t("list.noCoordinates")]),
      ...(place.isDemo ? [t("list.demo")] : [])
    ]
  }));
  return (
    <AdminContentShell>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page-title text-content">{t("places.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-content-muted">{t("places.intro")}</p>
        </div>
        <CreateRecord areas={areas} resource="places" />
      </header>
      <ContentList areas={areas} filters={filters} pagination={page.pagination} pathname="/admin/places" rows={rows} />
    </AdminContentShell>
  );
}
