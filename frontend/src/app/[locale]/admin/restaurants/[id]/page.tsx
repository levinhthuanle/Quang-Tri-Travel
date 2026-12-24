import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { RestaurantEditor } from "@/components/admin/content/restaurant-editor";
import type { AdminEnums, AdminRestaurant, AreaOption } from "@/components/admin/content/types";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("restaurants.editTitle") };
}

export default async function AdminRestaurantPage({ params }: Props) {
  await requireRole(["ADMIN"]);
  const { id } = await params;
  const [restaurant, areas, enums] = await Promise.all([
    backend.admin.content.get<AdminRestaurant>("restaurants", id),
    backend.admin.areas() as Promise<AreaOption[]>,
    backend.admin.enums() as Promise<AdminEnums>
  ]);
  if (!restaurant) notFound();
  return (
    <AdminContentShell>
      <RestaurantEditor areas={areas} enums={enums} initial={restaurant} key={restaurant.id} />
    </AdminContentShell>
  );
}
