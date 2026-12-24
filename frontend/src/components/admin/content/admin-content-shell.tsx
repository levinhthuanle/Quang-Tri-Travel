import type { ReactNode } from "react";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { AdminSectionNav } from "./admin-section-nav";

/** Frame of every content-admin page: the app shell (with the admin messages), section tabs, then the page. */
export function AdminContentShell({ children }: { children: ReactNode }) {
  return (
    <AppShell clientNamespaces={["admin"]}>
      <PageContainer>
        <AdminSectionNav />
        {children}
      </PageContainer>
    </AppShell>
  );
}
