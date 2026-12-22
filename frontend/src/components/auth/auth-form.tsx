"use client";

// The raw router is needed for ?next=, which already holds a public localized URL (not an internal route).
// eslint-disable-next-line no-restricted-imports
import { useRouter as useRawRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormEvent, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Button, Input } from "@/components/ui";
import { useApiErrorMessage } from "@/i18n/api-error";
import { sanitizeNextPath } from "@/modules/identity/shared";

type AuthFormMode = "login" | "register";

type AuthFormProps = {
  mode: AuthFormMode;
};

// Demo accounts exist only in seeded dev/staging databases (prisma/seed.ts).
const DEMO_PASSWORD = "VeQuangTri@123";
const demoAccounts = [
  { key: "admin", email: "admin@vequangtri.demo" },
  { key: "moderator", email: "moderator@vequangtri.demo" },
  { key: "partner", email: "partner@vequangtri.demo" },
  { key: "user", email: "user@vequangtri.demo" }
] as const;

export function AuthForm({ mode }: AuthFormProps) {
  const t = useTranslations("auth.form");
  const apiErrorMessage = useApiErrorMessage();
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const rawRouter = useRawRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    const form = new FormData(event.currentTarget);
    const payload =
      mode === "register"
        ? {
            fullName: String(form.get("fullName") ?? ""),
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? "")
          }
        : {
            email: String(form.get("email") ?? ""),
            password: String(form.get("password") ?? "")
          };

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !result?.ok) {
        setError(apiErrorMessage(result, t("failed")));
        return;
      }

      // ?next= holds a public, already-localized URL set by src/proxy.ts; otherwise go to the dashboard.
      const nextPath = sanitizeNextPath(searchParams.get("next"), "");
      if (nextPath) rawRouter.push(nextPath);
      else router.push("/");
      rawRouter.refresh();
    } catch {
      setError(tErrors("network"));
    } finally {
      setIsSubmitting(false);
    }
  }

  function fillDemoAccount(email: string) {
    const emailInput = document.querySelector<HTMLInputElement>('input[name="email"]');
    const passwordInput = document.querySelector<HTMLInputElement>('input[name="password"]');
    if (emailInput) emailInput.value = email;
    if (passwordInput) passwordInput.value = DEMO_PASSWORD;
  }

  return (
    <form aria-describedby={error ? "auth-form-error" : undefined} className="space-y-4" onSubmit={submitForm}>
      {mode === "register" ? (
        <label className="block">
          <span className="text-sm font-semibold text-content">{t("fullName")}</span>
          <Input
            autoComplete="name"
            className="mt-2"
            name="fullName"
            placeholder={t("fullNamePlaceholder")}
            required
            type="text"
          />
        </label>
      ) : null}

      <label className="block">
        <span className="text-sm font-semibold text-content">{t("email")}</span>
        <Input
          autoComplete="email"
          className="mt-2"
          name="email"
          placeholder="ban@example.com"
          required
          type="email"
        />
      </label>

      <label className="block">
        <span className="text-sm font-semibold text-content">{t("password")}</span>
        <Input
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          className="mt-2"
          minLength={mode === "register" ? 8 : 1}
          name="password"
          placeholder="••••••••"
          required
          type="password"
        />
      </label>

      {error ? (
        <div
          className="rounded-app border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger"
          id="auth-form-error"
          role="alert"
        >
          {error}
        </div>
      ) : null}

      <Button
        fullWidth
        isLoading={isSubmitting}
        loadingLabel={mode === "register" ? t("submittingRegister") : t("submittingLogin")}
        type="submit"
      >
        {mode === "register" ? t("submitRegister") : t("submitLogin")}
      </Button>

      {mode === "login" ? (
        <div className="space-y-2 rounded-app bg-brand-soft p-3">
          <p className="text-xs font-semibold uppercase text-brand-strong">
            {t("demoAccounts")}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {demoAccounts.map((account) => (
              <button
                className="min-h-11 rounded-app-sm bg-surface-elevated px-3 py-2 text-sm font-semibold text-content shadow-sm transition hover:text-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/20"
                key={account.email}
                onClick={() => fillDemoAccount(account.email)}
                type="button"
              >
                {t(`demo.${account.key}`)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}
