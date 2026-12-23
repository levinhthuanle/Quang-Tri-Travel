import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { AreaEditor } from "@/components/admin/content/area-editor";
import type { AdminArea } from "@/components/admin/content/types";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("areas.editTitle") };
}

export default async function AdminAreaPage({ params }: Props) {
  await requireRole(["ADMIN"]);
  const { id } = await params;
  const area = await backend.admin.content.get<AdminArea>("areas", id);
  if (!area) notFound();
  return (
    <AdminContentShell>
      <AreaEditor initial={area} key={area.id} />
    </AdminContentShell>
  );
}
