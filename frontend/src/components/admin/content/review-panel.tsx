"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useApproveRecord, type BulkResource } from "./bulk-actions";
import { Panel, type Status } from "./editor-kit";
import { NEEDS_REVIEW, flagBadges, sourceHref, toneClass } from "./review-flags";

/** Editor panel for imported records: sources (as links), flags, and an "approved" button while it needs review. */
export function ReviewPanel({
  resource,
  recordId,
  flags,
  sources,
  onApproved
}: {
  resource: BulkResource;
  recordId: string;
  flags: string[];
  sources: string[];
  onApproved: () => Promise<void> | void;
}) {
  const t = useTranslations("admin.content");
  const approve = useApproveRecord(resource);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });
  if (flags.length === 0 && sources.length === 0) return null;
  const needsReview = flags.includes(NEEDS_REVIEW);

  async function markApproved() {
    setBusy(true);
    try {
      await approve(recordId);
      await onApproved();
      setStatus({ tone: "success", text: t("review.approved") });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : t("requestFailed") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel description={needsReview ? t("review.pendingHint") : undefined} title={t("review.title")}>
      <div className="grid gap-1.5">
        <p className="text-sm font-semibold text-content">{t("review.flags")}</p>
        <p className="flex flex-wrap gap-1.5">
          {flagBadges(flags, true).map((badge) => (
            <span
              className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", toneClass[badge.tone])}
              key={badge.flag}
              title={badge.flag}
            >
              {badge.message ? t(`flags.${badge.message}`, badge.values) : badge.flag}
            </span>
          ))}
        </p>
      </div>
      <div className="grid gap-1.5">
        <p className="text-sm font-semibold text-content">{t("review.sources")}</p>
        {sources.length ? (
          <ul className="grid gap-1 text-sm">
            {sources.map((source) => {
              const href = sourceHref(source);
              return (
                <li className="break-all" key={source}>
                  {href ? (
                    <a
                      className="font-semibold text-brand-strong underline-offset-4 hover:underline"
                      href={href}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {decodeSafely(href)}
                    </a>
                  ) : (
                    <span className="text-content-muted">{source}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-content-muted">{t("review.noSources")}</p>
        )}
      </div>
      {needsReview ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button isLoading={busy} onClick={markApproved} size="sm" variant="secondary">
            {t("review.approve")}
          </Button>
          <span className="text-xs leading-5 text-content-muted">{t("review.approveHint")}</span>
        </div>
      ) : null}
      {status.text ? (
        <p aria-live="polite" className={cn("text-sm", status.tone === "error" ? "text-danger" : "text-success")}>
          {status.text}
        </p>
      ) : null}
    </Panel>
  );
}

function decodeSafely(url: string) {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}
