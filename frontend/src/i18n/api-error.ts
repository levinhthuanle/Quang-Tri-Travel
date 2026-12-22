"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { readApiError } from "@/lib/api/client";

/**
 * Turns a backend error body into a localized message (spec 008: the backend answers stable `error.code`s, the UI owns
 * the wording in messages/<locale>/errors.json → api.<CODE>). Unknown codes fall back to the caller's message rather
 * than showing the backend's English developer text.
 */
export function useApiErrorMessage() {
  const t = useTranslations("errors");
  return useCallback(
    (body: unknown, fallback: string) => {
      const { code } = readApiError(body, fallback);
      const key = `api.${code}` as Parameters<typeof t>[0];
      return code && t.has(key) ? t(key) : fallback;
    },
    [t]
  );
}
