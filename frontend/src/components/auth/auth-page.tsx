import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { BrandLogo } from "@/components/common/brand-logo";
import { AppBackground } from "@/components/layout/app-background";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { brand } from "@/config/brand";
import { Link } from "@/i18n/navigation";

/** Shared layout of the sign-in and sign-up pages. */
export async function AuthPage({ mode }: { mode: "login" | "register" }) {
  const t = await getTranslations(`auth.${mode}`);
  const tForm = await getTranslations("auth.form");

  return (
    <main className="relative isolate grid min-h-screen place-items-center bg-canvas p-4 text-content">
      <AppBackground />
      <div className="absolute right-4 top-4 z-10">
        <Suspense>
          <LanguageSwitcher />
        </Suspense>
      </div>
      <section className="relative z-10 w-full max-w-md rounded-[28px] bg-surface-elevated/[0.65] p-6 shadow-panel backdrop-blur">
        <Link className="flex items-center gap-3" href="/">
          <BrandLogo className="size-12" priority />
          <p className="text-sm font-semibold text-brand-strong">{brand.name}</p>
        </Link>
        <h1 className="mt-2 text-page-title">{t("title")}</h1>
        <p className="mt-2 text-sm leading-6 text-content-muted">{t("subtitle")}</p>

        <div className="mt-6">
          <Suspense fallback={<div className="rounded-app bg-brand-soft p-4 text-sm">{tForm("loadingForm")}</div>}>
            <AuthForm mode={mode} />
          </Suspense>
        </div>

        <p className="mt-5 text-center text-sm text-content-muted">
          {mode === "login" ? t("noAccount") : t("hasAccount")}{" "}
          <Link
            className="font-bold text-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20"
            href={mode === "login" ? "/register" : "/login"}
          >
            {mode === "login" ? t("registerLink") : t("loginLink")}
          </Link>
        </p>
      </section>
    </main>
  );
}
