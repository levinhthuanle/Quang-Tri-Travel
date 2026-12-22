import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { getTranslations } from "next-intl/server";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { requireRole } from "@/modules/identity";
import { backend } from "@/lib/api/backend";
import { ClientMessages } from "@/i18n/client-messages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("metaTitle") };
}

type AdminInitialData = ComponentProps<typeof AdminDashboard>["initialData"];
type AdminReviewPage = { items: Array<{ status: string }>; pagination: { total: number } };

const FIRST_PAGE = { q: "", page: 1, limit: 12 };

export default async function AdminPage() {
  const user = await requireRole(["ADMIN", "MODERATOR"]);

  if (user.role === "MODERATOR") {
    const [reviews, enums] = await Promise.all([
      backend.admin.reviews(FIRST_PAGE) as Promise<AdminReviewPage>,
      backend.admin.enums()
    ]);
    const initialData = {
        user,
        dashboard: {
          stats: {
            users: 0,
            lockedUsers: 0,
            restaurants: 0,
            inactiveRestaurants: 0,
            reviews: reviews.pagination.total,
            hiddenReviews: reviews.items.filter((review) => review.status === "HIDDEN").length,
            flaggedReviews: reviews.items.filter((review) => review.status === "FLAGGED").length,
            tours: 0
          },
          recentReviews: [],
          recentTours: []
        },
        restaurants: { items: [], pagination: { total: 0 } },
        users: { items: [], pagination: { total: 0 } },
        reviews,
        areas: [],
        enums
      } as unknown as AdminInitialData;

    return (
      <ClientMessages extra={["admin"]}>
        <AdminDashboard initialData={initialData} />
      </ClientMessages>
    );
  }

  const [dashboard, restaurants, users, reviews, areas, enums] = await Promise.all([
    backend.admin.dashboard(),
    backend.admin.restaurants(FIRST_PAGE),
    backend.admin.users(FIRST_PAGE),
    backend.admin.reviews(FIRST_PAGE),
    backend.admin.areas(),
    backend.admin.enums()
  ]);

  // Shapes are the backend contract (specs/008-fastapi-backend/contracts/api.md, /api/admin/*).
  const initialData = { user, dashboard, restaurants, users, reviews, areas, enums } as unknown as AdminInitialData;

  return (
      <ClientMessages extra={["admin"]}>
        <AdminDashboard initialData={initialData} />
      </ClientMessages>
    );
}
