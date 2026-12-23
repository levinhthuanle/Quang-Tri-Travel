import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { PlaceEditor } from "@/components/admin/content/place-editor";
import type { AdminPlace, AreaOption } from "@/components/admin/content/types";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("places.editTitle") };
}

export default async function AdminPlacePage({ params }: Props) {
  await requireRole(["ADMIN"]);
  const { id } = await params;
  const [place, areas] = await Promise.all([
    backend.admin.content.get<AdminPlace>("places", id),
    backend.admin.areas() as Promise<AreaOption[]>
  ]);
  if (!place) notFound();
  return (
    <AdminContentShell>
      <PlaceEditor areas={areas} initial={place} key={place.id} />
    </AdminContentShell>
  );
}
