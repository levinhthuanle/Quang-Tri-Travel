import type { AppLocale } from "./routing";

type Bilingual<F extends string> = { [K in `${F}Vi`]: string | null } & { [K in `${F}En`]?: string | null };

/**
 * Read a bilingual DB field (`nameVi` / `nameEn`, research R2) in the requested locale.
 * `isFallback` is true when English was requested but only Vietnamese exists (spec 001 US2-4).
 */
export function localized<F extends string>(row: Bilingual<F>, field: F, locale: AppLocale) {
  const vi = (row as Record<string, string | null | undefined>)[`${field}Vi`] ?? "";
  if (locale === "vi") return { value: vi, isFallback: false };
  const en = (row as Record<string, string | null | undefined>)[`${field}En`];
  return en && en.trim() ? { value: en, isFallback: false } : { value: vi, isFallback: true };
}
