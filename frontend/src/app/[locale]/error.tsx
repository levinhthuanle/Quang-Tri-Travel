"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errors.runtime");
  const tCommon = useTranslations("common");

  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-6 text-content">
      <section className="w-full max-w-xl rounded-[24px] bg-surface-elevated/[0.88] p-6 shadow-panel">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-app bg-danger-soft text-danger">
            <AlertTriangle aria-hidden="true" size={23} />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase text-danger">{t("eyebrow")}</p>
            <h1 className="mt-2 text-page-title">{t("title")}</h1>
            <p className="mt-2 text-sm leading-6 text-content-muted">
              {/* Raw error messages are developer-facing; show them outside production only. */}
              {process.env.NODE_ENV !== "production" && error.message ? error.message : t("body")}
            </p>
            <Button className="mt-5" onClick={reset} type="button">
              <RefreshCw aria-hidden="true" size={17} />
              {tCommon("retry")}
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
