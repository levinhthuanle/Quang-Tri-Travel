import { describe, expect, it } from "vitest";
import { localizeReason } from "./tour-reason";

const vi: Record<string, string> = {
  withinKm: "Trong phạm vi {km} km",
  priceUnknown: "Chưa rõ giá",
  mealFit: "Hợp cho {meal}",
  betweenMeals: "Tham quan giữa các bữa"
};
const translate = (key: string, values: Record<string, string> = {}) =>
  Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), vi[key] ?? key);
const meal = (m: string) => ({ BREAKFAST: "Bữa sáng" })[m] ?? m;

describe("localizeReason", () => {
  it("translates every engine phrase", () => {
    expect(localizeReason("Within 20 km range. Price not listed yet. Good fit for breakfast", translate, meal)).toBe(
      "Trong phạm vi 20 km. Chưa rõ giá. Hợp cho bữa sáng"
    );
    expect(localizeReason("Sightseeing between meals", translate, meal)).toBe("Tham quan giữa các bữa");
  });

  it("keeps text it does not know", () => {
    expect(localizeReason("Quán ruột của nhà mình", translate, meal)).toBe("Quán ruột của nhà mình");
  });
});
