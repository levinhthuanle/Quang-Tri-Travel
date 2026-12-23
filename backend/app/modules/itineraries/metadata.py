"""Backend part of withFoodTourUiMetadata (src/lib/api/ui-metadata.ts @ 33cca9a): the normalized
`totalTravelMinutes` and the `summary` block. Image/displayName decorations stay in the frontend (contracts/api.md).
"""

from typing import Any

from app.modules.recommendations import engine_transport_mode
from app.modules.routing import estimate_travel_minutes


def normalized_travel_minutes(tour: dict[str, Any]) -> int:
    """Repairs stale totals: each leg counts at least its distance-based estimate."""
    stored_total = tour.get("totalTravelMinutes") or 0
    mode = tour.get("transportMode")
    stops = tour.get("stops") or []
    if not mode or not stops:
        return stored_total

    mode = engine_transport_mode(mode)
    recalculated = 0
    for stop in stops:
        stored_leg = stop.get("estimatedTravelMinutes") or 0
        distance_km = stop.get("distanceFromPreviousKm") or 0
        distance_based = estimate_travel_minutes(distance_km, mode) if distance_km > 0 else 0
        recalculated += max(stored_leg, distance_based)
    return max(stored_total, recalculated)


def with_tour_summary(tour: dict[str, Any]) -> dict[str, Any]:
    """`summary.unknownCostStops`: restaurant stops without a known price, left out of `totalCost`."""
    total_travel_minutes = normalized_travel_minutes(tour)
    stops = tour.get("stops") or []
    restaurant_stops = [stop for stop in stops if stop.get("kind", "restaurant") == "restaurant"]
    return {
        **tour,
        "totalTravelMinutes": total_travel_minutes,
        "summary": {
            "totalCost": tour.get("totalCost") or 0,
            "totalDistanceKm": tour.get("totalDistanceKm") or 0,
            "totalTravelMinutes": total_travel_minutes,
            "stopCount": len(stops),
            "placeStops": len(stops) - len(restaurant_stops),
            "unknownCostStops": sum(1 for stop in restaurant_stops if stop.get("isCostKnown") is False),
        },
    }
