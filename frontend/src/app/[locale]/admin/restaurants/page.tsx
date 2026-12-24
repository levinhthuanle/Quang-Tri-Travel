import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { ContentList, readFilters } from "@/components/admin/content/content-list";
import { CreateRecord } from "@/components/admin/content/create-record";
import type { AdminEnums, AdminRestaurant, AreaOption, Page } from "@/components/admin/content/types";
import type { RestaurantType } from "@/lib/domain";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("restaurants.title") };
}

export default async function AdminRestaurantsPage({ searchParams }: Props) {
  await requireRole(["ADMIN"]);
  const filters = readFilters(await searchParams);
  const [t, tEnums, page, areas, enums] = await Promise.all([
    getTranslations("admin.content"),
    getTranslations("enums"),
    backend.admin.content.list<Page<AdminRestaurant>>("restaurants", { ...filters, limit: 30 }),
    backend.admin.areas() as Promise<AreaOption[]>,
    backend.admin.enums() as Promise<AdminEnums>
  ]);
  const rows = page.items.map((r) => {
    const photos = r.images.filter((image) => image.kind !== "menu");
    const menus = r.images.length - photos.length;
    return {
      id: r.id,
      name: r.name,
      detail: r.address,
      area: r.area,
      isActive: r.isActive,
      edited: r.editedFields.length > 0,
      image: photos[0] ?? r.images[0] ?? null,
      flags: r.flags,
      badges: [
        tEnums(`restaurantType.${r.type as RestaurantType}`),
        t("list.photos", { count: photos.length }),
        ...(menus ? [t("list.menus", { count: menus })] : []),
        ...(r.hasPriceInfo ? [] : [t("list.noPrice")]),
        ...(r.isDemo ? [t("list.demo")] : [])
      ]
    };
  });
  return (
    <AdminContentShell>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page-title text-content">{t("restaurants.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-content-muted">{t("restaurants.intro")}</p>
        </div>
        <CreateRecord areas={areas} resource="restaurants" restaurantTypes={enums.restaurantTypes} />
      </header>
      <ContentList
        areas={areas}
        filters={filters}
        pagination={page.pagination}
        pathname="/admin/restaurants"
        rows={rows}
      />
    </AdminContentShell>
  );
}
