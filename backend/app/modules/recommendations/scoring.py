"""Port of src/modules/recommendations/scoring.ts @ 33cca9a."""

from app.modules.routing import haversine_distance_km, js_number_text, to_fixed

from .budget import estimate_stop_cost_per_person
from .domain import RecommendationCandidate, RecommendationInput, ScoredCandidate

MEAL_TAG_MAP: dict[str, list[str]] = {
    "BREAKFAST": ["breakfast", "noodle", "coffee"],
    "LUNCH": ["lunch", "local-food", "vegetarian"],
    "SNACK": ["snack", "dessert", "coffee", "street-food"],
    "DINNER": ["dinner", "seafood", "night-food"],
    "COFFEE": ["coffee", "dessert"],
    "NIGHT": ["night-food", "street-food", "seafood"],
}


def _normalize(values: list[str]) -> list[str]:
    return [item for item in (value.lower().strip() for value in values) if item]


def has_allergy_conflict(candidate: RecommendationCandidate, allergies: list[str]) -> bool:
    normalized_allergies = _normalize(allergies)
    if not normalized_allergies:
        return False
    candidate_allergens = _normalize(candidate["allergens"])
    return any(allergy in candidate_allergens for allergy in normalized_allergies)


def matches_meal_type(candidate: RecommendationCandidate, meal_type: str) -> bool:
    tags = _normalize(candidate["tags"])
    return any(tag in tags for tag in MEAL_TAG_MAP[str(meal_type)])


def score_candidate(candidate: RecommendationCandidate, data: RecommendationInput, meal_type: str) -> ScoredCandidate:
    tags = _normalize(candidate["tags"])
    preferences = _normalize(data.preferences)
    matched_preferences = [preference for preference in preferences if preference in tags]
    distance_km = haversine_distance_km(data.start, candidate)
    estimated_cost_per_person = estimate_stop_cost_per_person(candidate["minPrice"], candidate["maxPrice"])
    per_person_budget = data.budget / data.number_of_people
    reasons: list[str] = []

    score = 0.0
    if matched_preferences:
        score += min(30, len(matched_preferences) * 10)
        reasons.append(f"Matches preferences: {', '.join(matched_preferences)}")

    if not data.vegetarian or candidate["isVegetarianFriendly"]:
        score += 20
        if data.vegetarian:
            reasons.append("Vegetarian friendly")

    score += min(15, candidate["ratingAverage"] * 3)
    if candidate["ratingAverage"] >= 4.5:
        reasons.append("Highly rated")

    score += max(0, 15 - (distance_km / data.max_distance_km) * 15)
    if distance_km <= data.max_distance_km:
        reasons.append(f"Within {js_number_text(data.max_distance_km)} km range")

    score += max(0, 10 - (estimated_cost_per_person / per_person_budget) * 10)
    if estimated_cost_per_person <= per_person_budget:
        reasons.append("Fits budget")

    if matches_meal_type(candidate, meal_type):
        score += 8
        reasons.append(f"Good fit for {str(meal_type).lower()}")

    if candidate["isSpicy"] and "spicy" in preferences:
        score += 5
        reasons.append("Matches spicy preference")

    return ScoredCandidate(
        candidate=candidate,
        score=to_fixed(score, 2),
        estimated_cost_per_person=estimated_cost_per_person,
        distance_km=distance_km,
        reasons=reasons or ["Balanced score across rating, distance and budget"],
    )
