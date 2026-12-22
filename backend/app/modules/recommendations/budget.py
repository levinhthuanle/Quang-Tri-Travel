"""Port of src/modules/recommendations/budget.ts @ 33cca9a."""

from app.modules.routing import js_round


def estimate_stop_cost_per_person(min_price: int, max_price: int) -> int:
    return js_round((min_price + max_price) / 2)


def fits_remaining_budget(
    *, current_total_cost: int, stop_cost_per_person: int, number_of_people: int, total_budget: int
) -> bool:
    return current_total_cost + stop_cost_per_person * number_of_people <= total_budget
