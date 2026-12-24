"""Pure recommendation engine (no DB). Port of src/modules/recommendations/recommendation-engine.ts @ 33cca9a."""

from dataclasses import replace
from datetime import datetime, timedelta
from typing import Any

from app.core.serialize import iso
from app.modules.routing import estimate_travel_minutes, haversine_distance_km, to_fixed

from .budget import fits_remaining_budget
from .domain import PlaceCandidate, RecommendationCandidate, RecommendationInput, ScoredCandidate
from .opening_hours import is_open_at, to_vietnam_time
from .scoring import has_allergy_conflict, score_candidate

ENGINE_NAME = "rule-based-weighted-recommendation"
_STOP_OFFSETS_MINUTES = [0, 240, 480, 690, 840, 960, 1110, 1260]


def schedule_time_for_stop(start_at: datetime, stop_index: int) -> datetime:
    offset = _STOP_OFFSETS_MINUTES[stop_index] if stop_index < len(_STOP_OFFSETS_MINUTES) else stop_index * 180
    return start_at + timedelta(minutes=offset)


def diversity_penalty(candidate: RecommendationCandidate, selected: list[ScoredCandidate]) -> int:
    candidate_tags = set(candidate["tags"])
    if not candidate_tags:
        # Untagged (real catalog) restaurants: avoid the same kind of venue for every meal instead.
        return min(12, 3 * sum(1 for item in selected if item.candidate["type"] == candidate["type"]))
    overlap = sum(1 for item in selected for tag in item.candidate["tags"] if tag in candidate_tags)
    return min(12, overlap * 2)


# Sightseeing stops (tourist places) slotted into the free time between meals.
PLACE_VISIT_MINUTES = 60  # planning estimate: the catalog has no visit durations
MAX_PLACE_STOPS = 3
MAX_PLACE_ONLY_STOPS = 4

WARNING_MESSAGES = {
    "AREA_HAS_NO_STOPS": "No restaurants or tourist places were found in or near this area yet.",
    "NO_RESTAURANTS_IN_AREA": "This area has no restaurants yet; the trip only visits tourist places.",
    "NOT_ENOUGH_RESTAURANTS": "Not enough eligible restaurants matched all constraints.",
    "UNKNOWN_PRICES": "Some restaurants have no price information yet; they are not counted in the total cost.",
    "MUST_VISIT_NOT_SCHEDULED": "Some requested places did not fit between the meals of this trip.",
}


def _is_open_or_unknown(candidate: RecommendationCandidate, moment: datetime) -> bool:
    """No opening hours on record means unknown, not closed."""
    hours = candidate["openingHours"]
    return not hours or is_open_at(hours, moment)


def leg_penalty(candidate: RecommendationCandidate, previous: Any, max_distance_km: float) -> float:
    """Keeps consecutive meals close together: up to 8 points off for a leg as long as the whole search radius."""
    return min(8.0, haversine_distance_km(previous, candidate) / max_distance_km * 8)


def _select_restaurants(
    data: RecommendationInput, candidates: list[RecommendationCandidate]
) -> list[tuple[int, ScoredCandidate]]:
    """One restaurant per requested meal slot (when any fits), as `(slot index, scored candidate)`, in time order."""
    filtered = [
        candidate
        for candidate in candidates
        if not has_allergy_conflict(candidate, data.allergies)
        and not (data.vegetarian and not candidate["isVegetarianFriendly"])
        and haversine_distance_km(data.start, candidate) <= data.max_distance_km
    ]

    selected: list[ScoredCandidate] = []
    slots: list[int] = []
    total_cost = 0
    for index in range(min(data.desired_stops, len(data.meal_types))):
        meal_type = data.meal_types[index]
        planned_time = schedule_time_for_stop(data.start_at, index)
        selected_ids = {item.candidate["id"] for item in selected}
        previous: Any = selected[-1].candidate if selected else data.start
        available = []
        for candidate in filtered:
            if candidate["id"] in selected_ids or not _is_open_or_unknown(candidate, planned_time):
                continue
            scored = score_candidate(candidate, data, meal_type)
            penalty = diversity_penalty(candidate, selected) + leg_penalty(candidate, previous, data.max_distance_km)
            scored = replace(scored, score=to_fixed(scored.score - penalty, 2))
            if fits_remaining_budget(
                current_total_cost=total_cost,
                stop_cost_per_person=scored.estimated_cost_per_person,
                number_of_people=data.number_of_people,
                total_budget=data.budget,
            ):
                available.append(scored)
        available.sort(key=lambda item: -item.score)

        if not available:
            continue
        chosen = available[0]
        selected.append(chosen)
        slots.append(index)
        total_cost += chosen.estimated_cost_per_person * data.number_of_people
    return list(zip(slots, selected, strict=True))


def _eligible_places(data: RecommendationInput, places: list[PlaceCandidate]) -> list[PlaceCandidate]:
    """Places with a location within reach of the start; places the traveller asked for are kept at any distance
    (whether they fit in the day is decided by the gap check)."""
    wanted = set(data.must_visit_place_ids)
    return [
        place
        for place in places
        if place.get("latitude") is not None
        and place.get("longitude") is not None
        and (place["id"] in wanted or haversine_distance_km(data.start, place) <= data.max_distance_km)
    ]


def _travel(here: Any, there: Any, mode: str) -> tuple[float, int]:
    distance_km = haversine_distance_km(here, there)
    return distance_km, estimate_travel_minutes(distance_km, mode)


def _plan_entries(
    data: RecommendationInput, selected: list[tuple[int, ScoredCandidate]], places: list[PlaceCandidate]
) -> list[tuple[str, Any, datetime, int]]:
    """The day as `(kind, item, planned_at, meal slot)` entries: meals at their slot times, places in the gaps."""
    remaining = list(places)
    wanted = set(data.must_visit_place_ids)
    entries: list[tuple[str, Any, datetime, int]] = []

    if not selected:
        # No restaurant fits (or the area has none): a sightseeing-only day, nearest place first.
        current: Any = data.start
        moment = data.start_at
        for _ in range(min(data.desired_stops, MAX_PLACE_ONLY_STOPS, len(remaining))):
            remaining.sort(
                key=lambda place, here=current: (place["id"] not in wanted, haversine_distance_km(here, place))
            )
            place = remaining.pop(0)
            if entries:
                moment += timedelta(minutes=_travel(current, place, data.transport_mode)[1])
            entries.append(("place", place, moment, -1))
            moment += timedelta(minutes=PLACE_VISIT_MINUTES)
            current = place
        return entries

    place_count = 0
    for index, (slot, meal) in enumerate(selected):
        meal_at = schedule_time_for_stop(data.start_at, slot)
        entries.append(("restaurant", meal, meal_at, slot))
        if index + 1 >= len(selected) or place_count >= MAX_PLACE_STOPS or not remaining:
            continue
        next_slot, next_meal = selected[index + 1]
        following = next_meal.candidate
        free_minutes = (schedule_time_for_stop(data.start_at, next_slot) - meal_at).total_seconds() / 60
        free_minutes -= meal.candidate["averageMealMinutes"]

        def detour(place: PlaceCandidate, here: Any = meal.candidate, there: Any = following) -> float:
            return haversine_distance_km(here, place) + haversine_distance_km(place, there)

        def fits(
            place: PlaceCandidate, here: Any = meal.candidate, there: Any = following, budget: float = free_minutes
        ) -> int | None:
            """Minutes from the meal to the place when the visit fits in the gap, else None."""
            to_place = _travel(here, place, data.transport_mode)[1]
            to_next = _travel(place, there, data.transport_mode)[1]
            return to_place if to_place + PLACE_VISIT_MINUTES + to_next <= budget else None

        remaining.sort(key=detour)
        # Requested places first (any that fits this gap), otherwise the place with the smallest detour.
        choice = next(
            ((place, minutes) for place in remaining if place["id"] in wanted and (minutes := fits(place)) is not None),
            None,
        )
        if choice is None:
            nearest = next((place for place in remaining if place["id"] not in wanted), None)
            minutes = fits(nearest) if nearest is not None else None
            if minutes is None:
                continue
            choice = (nearest, minutes)
        place, to_place = choice
        remaining.remove(place)
        place_count += 1
        visit_at = meal_at + timedelta(minutes=meal.candidate["averageMealMinutes"] + to_place)
        entries.append(("place", place, visit_at, -1))
    return entries


def _restaurant_stop(item: ScoredCandidate, data: RecommendationInput, slot: int) -> dict[str, Any]:
    return {
        "kind": "restaurant",
        "mealType": str(data.meal_types[slot]),
        "restaurant": item.candidate,
        "place": None,
        "recommendationScore": item.score,
        "estimatedCostPerPerson": item.estimated_cost_per_person,
        "estimatedCost": item.estimated_cost_per_person * data.number_of_people,
        "isCostKnown": item.is_cost_known,
        "estimatedMealMinutes": item.candidate["averageMealMinutes"],
        "reason": ". ".join(item.reasons),
    }


def _place_stop(place: PlaceCandidate, reason: str) -> dict[str, Any]:
    return {
        "kind": "place",
        "mealType": None,
        "restaurant": None,
        "place": place,
        "recommendationScore": None,
        "estimatedCostPerPerson": 0,
        "estimatedCost": 0,
        "isCostKnown": False,
        "estimatedMealMinutes": PLACE_VISIT_MINUTES,
        "reason": reason,
    }


def generate_recommendation(
    data: RecommendationInput,
    candidates: list[RecommendationCandidate],
    places: list[PlaceCandidate] | None = None,
) -> dict[str, Any]:
    """Restaurant stops for the requested meals, plus tourist places (when given) in the free time between them."""
    places = places or []
    selected = _select_restaurants(data, candidates)
    entries = _plan_entries(data, selected, _eligible_places(data, places))
    has_meals = bool(selected)

    current: Any = data.start
    total_cost = 0
    total_distance_km = 0.0
    total_travel_minutes = 0
    stops = []
    for kind, item, planned_at, slot in entries:
        target = item.candidate if kind == "restaurant" else item
        distance_from_previous_km = haversine_distance_km(current, target)
        estimated_travel_minutes = estimate_travel_minutes(distance_from_previous_km, data.transport_mode)
        total_distance_km += distance_from_previous_km
        total_travel_minutes += estimated_travel_minutes
        current = target
        if kind == "restaurant":
            body = _restaurant_stop(item, data, slot)
            total_cost += body["estimatedCost"]
        else:
            body = _place_stop(item, "Sightseeing between meals" if has_meals else "Sightseeing stop")
        stops.append(
            {
                "order": len(stops) + 1,
                **body,
                "plannedArrivalAt": iso(planned_at),
                "estimatedTravelMinutes": estimated_travel_minutes,
                "distanceFromPreviousKm": distance_from_previous_km,
            }
        )

    restaurant_stops = [stop for stop in stops if stop["kind"] == "restaurant"]
    warning_codes: list[str] = []
    if not candidates and not stops:
        warning_codes.append("AREA_HAS_NO_STOPS")
    elif not candidates:
        warning_codes.append("NO_RESTAURANTS_IN_AREA")
    elif len(restaurant_stops) < data.desired_stops:
        warning_codes.append("NOT_ENOUGH_RESTAURANTS")
    if any(not stop["isCostKnown"] for stop in restaurant_stops):
        warning_codes.append("UNKNOWN_PRICES")

    return {
        "stops": stops,
        "summary": {
            "requestedStops": data.desired_stops,
            "selectedStops": len(stops),
            "restaurantStops": len(restaurant_stops),
            "placeStops": len(stops) - len(restaurant_stops),
            "unknownCostStops": sum(1 for stop in restaurant_stops if not stop["isCostKnown"]),
            "totalCost": total_cost,
            "totalDistanceKm": to_fixed(total_distance_km, 2),
            "totalTravelMinutes": total_travel_minutes,
            "isRouteEstimated": True,
        },
        "warnings": [WARNING_MESSAGES[code] for code in warning_codes],
        "warningCodes": warning_codes,
    }


def generate_trip(
    data: RecommendationInput,
    number_of_days: int,
    candidates: list[RecommendationCandidate],
    places: list[PlaceCandidate] | None = None,
) -> dict[str, Any]:
    """A 1-3 day trip: one `generate_recommendation` per day (same clock time, next calendar day).

    Restaurants and places already used on an earlier day are not repeated (restaurants are reused only when the
    area has fewer than one per meal), requested places still missing are carried to the next day, and the budget
    is shared by the whole trip. All times, distances and costs come from the single-day engine.
    """
    places = places or []
    used_restaurants: set[str] = set()
    used_places: set[str] = set()
    spent = 0
    days: list[dict[str, Any]] = []
    codes: list[str] = []
    for index in range(number_of_days):
        fresh = [candidate for candidate in candidates if candidate["id"] not in used_restaurants]
        day_candidates = fresh if len(fresh) >= len(data.meal_types) else candidates
        day_data = replace(
            data,
            start_at=data.start_at + timedelta(days=index),
            budget=max(0, data.budget - spent),
            must_visit_place_ids=tuple(pid for pid in data.must_visit_place_ids if pid not in used_places),
        )
        result = generate_recommendation(
            day_data, day_candidates, [place for place in places if place["id"] not in used_places]
        )
        for stop in result["stops"]:
            if stop["restaurant"]:
                used_restaurants.add(stop["restaurant"]["id"])
            if stop["place"]:
                used_places.add(stop["place"]["id"])
        spent += result["summary"]["totalCost"]
        codes.extend(code for code in result["warningCodes"] if code not in codes)
        days.append(
            {
                "day": index + 1,
                "date": to_vietnam_time(day_data.start_at).date().isoformat(),
                "stops": result["stops"],
                "summary": result["summary"],
                "warningCodes": result["warningCodes"],
            }
        )

    if any(pid not in used_places for pid in data.must_visit_place_ids):
        codes.append("MUST_VISIT_NOT_SCHEDULED")
    summaries = [day["summary"] for day in days]
    return {
        "days": days,
        "summary": {
            "numberOfDays": number_of_days,
            "selectedStops": sum(item["selectedStops"] for item in summaries),
            "restaurantStops": sum(item["restaurantStops"] for item in summaries),
            "placeStops": sum(item["placeStops"] for item in summaries),
            "unknownCostStops": sum(item["unknownCostStops"] for item in summaries),
            "totalCost": sum(item["totalCost"] for item in summaries),
            "totalDistanceKm": to_fixed(sum(item["totalDistanceKm"] for item in summaries), 2),
            "totalTravelMinutes": sum(item["totalTravelMinutes"] for item in summaries),
            "isRouteEstimated": True,
        },
        "missingMustVisitPlaceIds": [pid for pid in data.must_visit_place_ids if pid not in used_places],
        "warnings": [WARNING_MESSAGES[code] for code in codes],
        "warningCodes": codes,
    }
