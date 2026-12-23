/**
 * The recommendation engine writes the reason for each stop as English phrases joined by ". "
 * (backend/app/modules/recommendations/scoring.py, engine.py). Saved tours keep that text, so it is translated here
 * at render time. Unknown phrases (e.g. a reason the traveller typed in the editor) are kept as they are.
 */
export type ReasonKey =
  | "preferences"
  | "vegetarian"
  | "highlyRated"
  | "withinKm"
  | "fitsBudget"
  | "priceUnknown"
  | "mealFit"
  | "spicy"
  | "betweenMeals"
  | "sightseeing";

type Translate = (key: ReasonKey, values?: Record<string, string>) => string;
type MealLabel = (mealType: string) => string;

const RULES: Array<[RegExp, ReasonKey, (m: RegExpMatchArray, meal: MealLabel) => Record<string, string>]> = [
  [/^Matches preferences: (.+)$/, "preferences", (m) => ({ tags: m[1] })],
  [/^Vegetarian friendly$/, "vegetarian", () => ({})],
  [/^Highly rated$/, "highlyRated", () => ({})],
  [/^Within ([\d.]+) km range$/, "withinKm", (m) => ({ km: m[1] })],
  [/^Fits budget$/, "fitsBudget", () => ({})],
  [/^Price not listed yet$/, "priceUnknown", () => ({})],
  [/^Good fit for (\w+)$/, "mealFit", (m, meal) => ({ meal: meal(m[1].toUpperCase()).toLocaleLowerCase() })],
  [/^Matches spicy preference$/, "spicy", () => ({})],
  [/^Sightseeing between meals$/, "betweenMeals", () => ({})],
  [/^Sightseeing stop$/, "sightseeing", () => ({})]
];

export function localizeReason(reason: string, translate: Translate, meal: MealLabel): string {
  if (!reason) return reason;
  return reason
    .split(/\.\s+/)
    .map((part) => part.replace(/\.$/, "").trim())
    .filter(Boolean)
    .map((part) => {
      for (const [pattern, key, values] of RULES) {
        const match = part.match(pattern);
        if (match) return translate(key, values(match, meal));
      }
      return part;
    })
    .join(". ");
}
