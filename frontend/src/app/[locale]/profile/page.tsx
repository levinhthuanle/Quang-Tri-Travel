import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LogoutButton } from "@/components/auth/logout-button";
import { ProfileForm } from "@/components/profile/profile-form";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { brand } from "@/config/brand";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profile.meta");
  return { title: t("title") };
}

export default async function ProfilePage() {
  const user = await requireUser();
  const t = await getTranslations("profile");

  return (
    <AppShell clientNamespaces={["profile"]}>
      <PageContainer size="6xl">
        {user.isGuest ? (
          // Guest mode (spec 008): no account to edit; invite the visitor to keep their data with one.
          <section className="rounded-[28px] bg-surface-elevated/[0.88] p-6 shadow-panel backdrop-blur">
            <div className="flex flex-col gap-5 md:flex-row md:items-center">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                <UserRound aria-hidden="true" size={26} />
              </span>
              <div className="flex-1">
                <p className="text-sm font-semibold uppercase text-brand-strong">{t("guest.eyebrow")}</p>
                <h1 className="mt-2 text-page-title text-content">{t("guest.title", { brand: brand.name })}</h1>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-content-muted">{t("guest.body")}</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                className="rounded-app bg-surface-inverse px-4 py-3 text-sm font-bold text-content-inverse transition hover:bg-brand-strong"
                href="/register"
              >
                {t("guest.register")}
              </Link>
              <Link
                className="rounded-app border border-line bg-surface px-4 py-3 text-sm font-bold text-content transition hover:border-brand hover:text-brand-strong"
                href="/login"
              >
                {t("guest.login")}
              </Link>
            </div>
          </section>
        ) : (
          <>
            <header className="flex flex-col gap-4 rounded-[28px] bg-surface-elevated/[0.88] p-5 shadow-panel backdrop-blur md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase text-brand-strong">{t("page.eyebrow")}</p>
                <h1 className="mt-2 text-page-title text-content">{t("page.title", { brand: brand.name })}</h1>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-content-muted">{t("page.description")}</p>
              </div>
              <div className="flex flex-col items-start gap-1 md:items-end">
                <LogoutButton />
                <p className="text-xs text-content-subtle">{t("account.logoutHint")}</p>
              </div>
            </header>

            <ProfileForm user={user} />
          </>
        )}
      </PageContainer>
    </AppShell>
  );
}
