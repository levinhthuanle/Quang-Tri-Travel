/** Minimal shape of a next-intl translator scoped to the "enums" namespace (client or server). */
type EnumsTranslator = ((key: never) => string) & { has: (key: never) => boolean };

/** Translated label for a restaurant tag slug; unknown slugs are shown as stored (conventions: shared enum labels). */
export function tagLabel(tEnums: EnumsTranslator, slug: string) {
  const key = `tag.${slug}` as never;
  return tEnums.has(key) ? tEnums(key) : slug;
}
