"""Types of the engine. Port of src/modules/recommendations/types.ts @ 33cca9a.

Candidates are plain dicts with the TS (camelCase) keys so that they serialize unchanged into `stops[].restaurant`:
id, name, slug, areaId, latitude, longitude, type, priceRange, minPrice, maxPrice, ratingAverage, ratingCount,
averageMealMinutes, isVegetarianFriendly, isSpicy, tags, allergens, openingHours, hasPriceInfo.

Real catalog restaurants may have no price (`hasPriceInfo` False, prices 0), no rating (count 0), no tags and no
opening hours: those are treated as unknown, never as "free", "badly rated" or "closed".

Place candidates (tourist sites) serialize into `stops[].place`: id, slug, nameVi, nameEn, areaId, address,
latitude, longitude, image ({url, alt} or None).
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

RecommendationCandidate = dict[str, Any]
PlaceCandidate = dict[str, Any]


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
    # Places the traveller asked for by name: tried first in every gap between meals (and may lie outside
    # `max_distance_km`). Empty = the original behaviour.
    must_visit_place_ids: tuple[str, ...] = ()


@dataclass
class ScoredCandidate:
    candidate: RecommendationCandidate
    score: float
    estimated_cost_per_person: int  # 0 when the price is unknown (see `is_cost_known`)
    distance_km: float
    is_cost_known: bool = True
    reasons: list[str] = field(default_factory=list)
