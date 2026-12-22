import { MapPinned, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AppBackground } from "@/components/layout/app-background";
import { buttonVariants } from "@/components/ui";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errors.notFound");

  return (
    <main className="relative isolate grid min-h-screen place-items-center bg-canvas p-6 text-content">
      <AppBackground />
      <section className="relative z-10 w-full max-w-xl rounded-[24px] bg-surface-elevated/[0.65] p-6 text-center shadow-panel">
        <div className="mx-auto flex size-14 items-center justify-center rounded-app bg-brand-soft text-brand-strong">
          <Search aria-hidden="true" size={26} />
        </div>
        <p className="mt-4 text-sm font-semibold uppercase text-brand-strong">404</p>
        <h1 className="mt-2 text-page-title">{t("title")}</h1>
        <p className="mt-2 text-sm leading-6 text-content-muted">{t("body")}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link className={buttonVariants()} href="/">
            {t("home")}
          </Link>
          <Link className={buttonVariants({ variant: "outline" })} href="/map">
            <MapPinned aria-hidden="true" size={17} />
            {t("map")}
          </Link>
        </div>
      </section>
    </main>
  );
}
