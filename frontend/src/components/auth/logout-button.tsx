"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";

export function LogoutButton() {
  const t = useTranslations("auth.logout");
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setIsSubmitting(true);
    setError("");

    try {
      await fetch("/api/auth/logout", { method: "POST" });
      // The proxy gives the next request a fresh guest session (spec 008), so the visitor lands back home as a guest.
      router.push("/");
      router.refresh();
    } catch {
      setError(t("failed"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2 text-sm font-bold text-ink shadow-sm transition hover:text-clay-700 disabled:opacity-70"
        disabled={isSubmitting}
        onClick={logout}
        type="button"
      >
        <LogOut aria-hidden="true" size={16} />
        {t("button")}
      </button>
      {error ? <span className="text-xs font-semibold text-danger">{error}</span> : null}
    </span>
  );
}
