"use client";

import { Copy, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { useApiErrorMessage } from "@/i18n/api-error";

type TourActionsProps = {
  tourId: string;
};

export function TourActions({ tourId }: TourActionsProps) {
  const t = useTranslations("tours.actions");
  const apiErrorMessage = useApiErrorMessage();
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function cloneTour() {
    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch(`/api/food-tours/${tourId}/clone`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: { id: string };
      } | null;
      if (response.ok && body?.ok && body.data) {
        router.push({ pathname: "/tours/[id]", params: { id: body.data.id } });
        router.refresh();
        return;
      }

      setError(apiErrorMessage(body, t("cloneFailed")));
    } catch {
      setError(t("cloneNetwork"));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function deleteTour() {
    const confirmed = window.confirm(t("confirmDelete"));
    if (!confirmed) return;

    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch(`/api/food-tours/${tourId}`, { method: "DELETE" });
      if (response.ok) {
        router.push("/tours");
        router.refresh();
        return;
      }

      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(apiErrorMessage(body, t("deleteFailed")));
    } catch {
      setError(t("deleteNetwork"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={isSubmitting}
          isLoading={isSubmitting}
          loadingLabel={t("working")}
          onClick={cloneTour}
          type="button"
          variant="outline"
        >
          <Copy aria-hidden="true" size={16} />
          {t("clone")}
        </Button>
        <Button
          disabled={isSubmitting}
          onClick={deleteTour}
          type="button"
          variant="danger"
        >
          <Trash2 aria-hidden="true" size={16} />
          {tCommon("delete")}
        </Button>
      </div>
      {error ? <p className="mt-2 text-sm font-semibold text-danger">{error}</p> : null}
    </div>
  );
}
