import { useTranslations } from "next-intl";

/** Small marker shown next to content that is displayed in Vietnamese on an English page (spec 001 US2-4). */
export function FallbackBadge({ show }: { show: boolean }) {
  const t = useTranslations("common");
  if (!show) return null;
  return (
    <span
      className="ml-2 inline-flex items-center rounded-full bg-surface-muted px-2 py-0.5 align-middle text-[11px] font-semibold text-content-muted"
      lang="en"
    >
      {t("vietnameseOnly")}
    </span>
  );
}
