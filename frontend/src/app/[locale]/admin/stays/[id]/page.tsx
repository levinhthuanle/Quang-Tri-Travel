import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminContentShell } from "@/components/admin/content/admin-content-shell";
import { StayEditor } from "@/components/admin/content/stay-editor";
import type { AdminStay, AreaOption } from "@/components/admin/content/types";
import { backend } from "@/lib/api/backend";
import { requireRole } from "@/modules/identity";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("stays.editTitle") };
}

export default async function AdminStayPage({ params }: Props) {
  await requireRole(["ADMIN"]);
  const { id } = await params;
  const [stay, areas] = await Promise.all([
    backend.admin.content.get<AdminStay>("stays", id),
    backend.admin.areas() as Promise<AreaOption[]>
  ]);
  if (!stay) notFound();
  return (
    <AdminContentShell>
      <StayEditor areas={areas} initial={stay} key={stay.id} />
    </AdminContentShell>
  );
}
