"""Types of the engine. Port of src/modules/recommendations/types.ts @ 33cca9a.

Candidates are plain dicts with the TS (camelCase) keys so that they serialize unchanged into `stops[].restaurant`:
id, name, slug, areaId, latitude, longitude, type, priceRange, minPrice, maxPrice, ratingAverage, ratingCount,
averageMealMinutes, isVegetarianFriendly, isSpicy, tags, allergens, openingHours.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

RecommendationCandidate = dict[str, Any]


@dataclass(frozen=True)
class RecommendationInput:
    start: dict[str, float]  # {"latitude", "longitude"}
    start_at: datetime
    budget: int
    number_of_people: int
    transport_mode: str  # WALKING | BICYCLE | MOTORBIKE | CAR
    preferences: list[str]
    vegetarian: bool
    allergies: list[str]
    desired_stops: int
    max_distance_km: float
    meal_types: list[str]


@dataclass
class ScoredCandidate:
    candidate: RecommendationCandidate
    score: float
    estimated_cost_per_person: int
    distance_km: float
    reasons: list[str] = field(default_factory=list)
