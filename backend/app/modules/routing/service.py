"""Route estimation. Port of src/modules/routing/route-service.ts @ 33cca9a.

`estimate_route` is the pure Haversine fallback (identical to the TS). `route` additionally asks OpenRouteService when
ENABLE_EXTERNAL_ROUTING=true and OPENROUTESERVICE_API_KEY is set, falling back to the estimate on any failure.
"""

import logging
from typing import Any

import httpx

from app.core.config import get_settings

from .haversine import estimate_travel_minutes, haversine_distance_km, to_fixed

logger = logging.getLogger("app.routing")

ORS_URL = "https://api.openrouteservice.org/v2/directions/{profile}/geojson"
ORS_PROFILE_BY_MODE = {
    "WALKING": "foot-walking",
    "BICYCLE": "cycling-regular",
    "MOTORBIKE": "driving-car",
    "CAR": "driving-car",
}
ORS_TIMEOUT_SECONDS = 8.0


def _point(point: dict[str, float]) -> dict[str, float]:
    return {"latitude": point["latitude"], "longitude": point["longitude"]}


def estimate_route(points: list[dict[str, float]], transport_mode: str) -> dict[str, Any]:
    legs = []
    total_distance_km = 0.0
    total_travel_minutes = 0
    for index in range(1, len(points)):
        origin, destination = _point(points[index - 1]), _point(points[index])
        distance_km = haversine_distance_km(origin, destination)
        travel_minutes = estimate_travel_minutes(distance_km, transport_mode)
        total_distance_km += distance_km
        total_travel_minutes += travel_minutes
        legs.append({"from": origin, "to": destination, "distanceKm": distance_km, "travelMinutes": travel_minutes})

    return {
        "provider": "haversine-fallback",
        "isEstimated": True,
        "transportMode": transport_mode,
        "totalDistanceKm": to_fixed(total_distance_km, 2),
        "totalTravelMinutes": total_travel_minutes,
        "polyline": [_point(point) for point in points],
        "legs": legs,
    }


def _openrouteservice_route(points: list[dict[str, float]], transport_mode: str, api_key: str) -> dict[str, Any]:
    response = httpx.post(
        ORS_URL.format(profile=ORS_PROFILE_BY_MODE[transport_mode]),
        json={"coordinates": [[point["longitude"], point["latitude"]] for point in points]},
        headers={"Authorization": api_key, "Accept": "application/geo+json, application/json"},
        timeout=ORS_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    feature = response.json()["features"][0]
    properties = feature["properties"]
    segments = properties.get("segments") or []
    if len(segments) != len(points) - 1:
        raise ValueError("Unexpected OpenRouteService segment count.")

    legs = []
    for index, segment in enumerate(segments):
        legs.append(
            {
                "from": _point(points[index]),
                "to": _point(points[index + 1]),
                "distanceKm": to_fixed(float(segment.get("distance", 0)) / 1000, 2),
                "travelMinutes": max(1, round(float(segment.get("duration", 0)) / 60)),
            }
        )
    summary = properties.get("summary") or {}
    return {
        "provider": "openrouteservice",
        "isEstimated": False,
        "transportMode": transport_mode,
        "totalDistanceKm": to_fixed(float(summary.get("distance", 0)) / 1000, 2),
        "totalTravelMinutes": sum(leg["travelMinutes"] for leg in legs),
        "polyline": [{"latitude": lat, "longitude": lng} for lng, lat in feature["geometry"]["coordinates"]],
        "legs": legs,
    }


def route(points: list[dict[str, float]], transport_mode: str) -> dict[str, Any]:
    settings = get_settings()
    if settings.enable_external_routing and settings.openrouteservice_api_key:
        try:
            return _openrouteservice_route(points, transport_mode, settings.openrouteservice_api_key)
        except Exception:  # noqa: BLE001 - any provider failure falls back to the estimate
            logger.warning("OpenRouteService failed; using the Haversine estimate", exc_info=True)
    return estimate_route(points, transport_mode)
