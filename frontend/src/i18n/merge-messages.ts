type Json = { [key: string]: unknown };

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Deep-merge `override` onto `base`. Used to lay the English catalog over the Vietnamese one so that any
 * missing English key shows Vietnamese text instead of a raw key (spec 001 FR-007, research R1b).
 * Empty strings in `override` are ignored (treated as "not translated yet").
 */
export function mergeMessages<T extends Json>(base: T, override: unknown): T {
  if (!isObject(override)) return base;
  const result: Json = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = result[key];
    if (isObject(current) && isObject(value)) result[key] = mergeMessages(current, value);
    else if (typeof value === "string" ? value.trim() !== "" : value !== undefined && value !== null) {
      if (!isObject(current)) result[key] = value;
    }
  }
  return result as T;
}
