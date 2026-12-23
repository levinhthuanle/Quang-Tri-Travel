"""Recommendations: the pure rule-based engine and its DB candidate loader. Public API below."""

from .budget import estimate_stop_cost_per_person, fits_remaining_budget
from .domain import PlaceCandidate, RecommendationCandidate, RecommendationInput, ScoredCandidate
from .engine import ENGINE_NAME, PLACE_VISIT_MINUTES, WARNING_MESSAGES, generate_recommendation, generate_trip
from .opening_hours import VIETNAM_TZ, is_open_at, to_vietnam_time
from .router import router
from .schemas import CoercedDate, RecommendationRequest
from .scoring import has_allergy_conflict, matches_meal_type, score_candidate
from .service import (
    engine_transport_mode,
    generate_for_request,
    list_place_candidates,
    list_recommendation_candidates,
    place_candidate,
    recommendation_input,
)

__all__ = [
    "ENGINE_NAME",
    "PLACE_VISIT_MINUTES",
    "CoercedDate",
    "VIETNAM_TZ",
    "WARNING_MESSAGES",
    "PlaceCandidate",
    "RecommendationCandidate",
    "RecommendationInput",
    "RecommendationRequest",
    "ScoredCandidate",
    "engine_transport_mode",
    "estimate_stop_cost_per_person",
    "fits_remaining_budget",
    "generate_for_request",
    "generate_recommendation",
    "generate_trip",
    "has_allergy_conflict",
    "is_open_at",
    "list_place_candidates",
    "place_candidate",
    "list_recommendation_candidates",
    "matches_meal_type",
    "recommendation_input",
    "router",
    "score_candidate",
    "to_vietnam_time",
]
