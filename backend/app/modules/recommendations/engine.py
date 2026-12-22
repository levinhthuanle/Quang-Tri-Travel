"""Pure recommendation engine (no DB). Port of src/modules/recommendations/recommendation-engine.ts @ 33cca9a."""

from dataclasses import replace
from datetime import datetime, timedelta
from typing import Any

from app.core.serialize import iso
from app.modules.routing import estimate_travel_minutes, haversine_distance_km, to_fixed

from .budget import fits_remaining_budget
from .domain import RecommendationCandidate, RecommendationInput, ScoredCandidate
from .opening_hours import is_open_at
from .scoring import has_allergy_conflict, score_candidate

ENGINE_NAME = "rule-based-weighted-recommendation"
_STOP_OFFSETS_MINUTES = [0, 240, 480, 690, 840, 960, 1110, 1260]


def schedule_time_for_stop(start_at: datetime, stop_index: int) -> datetime:
    offset = _STOP_OFFSETS_MINUTES[stop_index] if stop_index < len(_STOP_OFFSETS_MINUTES) else stop_index * 180
    return start_at + timedelta(minutes=offset)


def diversity_penalty(candidate: RecommendationCandidate, selected: list[ScoredCandidate]) -> int:
    candidate_tags = set(candidate["tags"])
    overlap = sum(1 for item in selected for tag in item.candidate["tags"] if tag in candidate_tags)
    return min(12, overlap * 2)


def nearest_neighbor_order(start: dict[str, float], selected: list[ScoredCandidate]) -> list[ScoredCandidate]:
    remaining = list(selected)
    ordered: list[ScoredCandidate] = []
    current: Any = start
    while remaining:
        # Stable in-place sort, like Array#sort in the TS.
        remaining.sort(key=lambda item, here=current: haversine_distance_km(here, item.candidate))
        chosen = remaining.pop(0)
        ordered.append(chosen)
        current = chosen.candidate
    return ordered


def generate_recommendation(data: RecommendationInput, candidates: list[RecommendationCandidate]) -> dict[str, Any]:
    filtered = [
        candidate
        for candidate in candidates
        if not has_allergy_conflict(candidate, data.allergies)
        and not (data.vegetarian and not candidate["isVegetarianFriendly"])
        and haversine_distance_km(data.start, candidate) <= data.max_distance_km
    ]

    selected: list[ScoredCandidate] = []
    total_cost = 0

    for index in range(min(data.desired_stops, len(data.meal_types))):
        meal_type = data.meal_types[index]
        planned_time = schedule_time_for_stop(data.start_at, index)
        selected_ids = {item.candidate["id"] for item in selected}
        available = []
        for candidate in filtered:
            if candidate["id"] in selected_ids or not is_open_at(candidate["openingHours"], planned_time):
                continue
            scored = score_candidate(candidate, data, meal_type)
            scored = replace(scored, score=to_fixed(scored.score - diversity_penalty(candidate, selected), 2))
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
        total_cost += chosen.estimated_cost_per_person * data.number_of_people

    current: Any = data.start
    total_distance_km = 0.0
    total_travel_minutes = 0
    stops = []
    for index, item in enumerate(nearest_neighbor_order(data.start, selected)):
        distance_from_previous_km = haversine_distance_km(current, item.candidate)
        estimated_travel_minutes = estimate_travel_minutes(distance_from_previous_km, data.transport_mode)
        total_distance_km += distance_from_previous_km
        total_travel_minutes += estimated_travel_minutes
        current = item.candidate
        stops.append(
            {
                "order": index + 1,
                "mealType": str(data.meal_types[index]) if index < len(data.meal_types) else "SNACK",
                "plannedArrivalAt": iso(schedule_time_for_stop(data.start_at, index)),
                "restaurant": item.candidate,
                "recommendationScore": item.score,
                "estimatedCostPerPerson": item.estimated_cost_per_person,
                "estimatedCost": item.estimated_cost_per_person * data.number_of_people,
                "estimatedMealMinutes": item.candidate["averageMealMinutes"],
                "estimatedTravelMinutes": estimated_travel_minutes,
                "distanceFromPreviousKm": distance_from_previous_km,
                "reason": ". ".join(item.reasons),
            }
        )

    return {
        "stops": stops,
        "summary": {
            "requestedStops": data.desired_stops,
            "selectedStops": len(stops),
            "totalCost": total_cost,
            "totalDistanceKm": to_fixed(total_distance_km, 2),
            "totalTravelMinutes": total_travel_minutes,
            "isRouteEstimated": True,
        },
        "warnings": ["Not enough eligible restaurants matched all constraints."]
        if len(stops) < data.desired_stops
        else [],
    }
