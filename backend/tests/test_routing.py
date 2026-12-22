"""Routing: port of haversine.test.ts @ 33cca9a + POST /maps/route."""

from types import SimpleNamespace

import httpx

from app.modules.routing import (
    estimate_route,
    estimate_travel_minutes,
    haversine_distance_km,
    js_number_text,
    js_round,
    to_fixed,
)
from app.modules.routing import service as routing_service

# --- haversine.test.ts ---------------------------------------------------------------------------------------


def test_returns_zero_for_identical_coordinates():
    point = {"latitude": 16.0544, "longitude": 108.2022}
    assert haversine_distance_km(point, dict(point)) == 0


def test_estimates_distance_between_nearby_points():
    distance = haversine_distance_km(
        {"latitude": 16.4637, "longitude": 107.5909}, {"latitude": 16.47, "longitude": 107.6}
    )
    assert 1 < distance < 2


def test_estimates_travel_time_by_transport_mode():
    assert estimate_travel_minutes(2, "WALKING") > estimate_travel_minutes(2, "MOTORBIKE")


def test_uses_a_brisk_walking_estimate():
    assert estimate_travel_minutes(3.15, "WALKING") == 27


def test_travel_time_is_at_least_one_minute():
    assert estimate_travel_minutes(0, "CAR") == 1


# --- JavaScript number semantics -----------------------------------------------------------------------------


def test_js_round_rounds_halves_up_like_math_round():
    assert js_round(2.5) == 3
    assert js_round(-2.5) == -2
    assert js_round(0.49999999999999994) == 0


def test_to_fixed_matches_number_to_fixed():
    assert to_fixed(1.005, 2) == 1.0  # 1.005 is 1.00499999... in binary, as in JS
    assert to_fixed(0.125, 2) == 0.13  # exact tie: away from zero, as in JS
    assert to_fixed(3.14159, 2) == 3.14


def test_js_number_text():
    assert js_number_text(15.0) == "15"
    assert js_number_text(0.5) == "0.5"
    assert js_number_text(10) == "10"


# --- estimateRoute -------------------------------------------------------------------------------------------


def test_estimate_route_sums_legs():
    points = [
        {"latitude": 16.4637, "longitude": 107.5909},
        {"latitude": 16.47, "longitude": 107.6},
        {"latitude": 16.48, "longitude": 107.61},
    ]
    route = estimate_route(points, "WALKING")
    assert route["provider"] == "haversine-fallback"
    assert route["isEstimated"] is True
    assert route["polyline"] == points
    assert len(route["legs"]) == 2
    assert route["totalTravelMinutes"] == sum(leg["travelMinutes"] for leg in route["legs"])
    assert route["totalDistanceKm"] == to_fixed(sum(leg["distanceKm"] for leg in route["legs"]), 2)
    assert route["legs"][0]["from"] == points[0]


# --- POST /maps/route ----------------------------------------------------------------------------------------

POINTS = [{"latitude": 16.4637, "longitude": 107.5909}, {"latitude": 16.47, "longitude": 107.6}]


def test_route_endpoint_returns_haversine_estimate(client):
    response = client.post("/api/maps/route", json={"points": POINTS})
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["data"] == estimate_route(POINTS, "MOTORBIKE")
    assert body["data"]["transportMode"] == "MOTORBIKE"


def test_route_endpoint_validates_points(client):
    response = client.post("/api/maps/route", json={"points": POINTS[:1]})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_FAILED"

    response = client.post("/api/maps/route", json={"points": POINTS, "transportMode": "PUBLIC_TRANSIT"})
    assert response.status_code == 422

    response = client.post("/api/maps/route", json={"points": [{"latitude": 91, "longitude": 0}, POINTS[0]]})
    assert response.status_code == 422


def _external_settings(monkeypatch):
    settings = SimpleNamespace(enable_external_routing=True, openrouteservice_api_key="test-key")
    monkeypatch.setattr(routing_service, "get_settings", lambda: settings)


def test_route_endpoint_uses_openrouteservice_when_enabled(client, monkeypatch):
    _external_settings(monkeypatch)
    calls = []

    def fake_post(url, json, headers, timeout):
        calls.append((url, json, headers))
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "features": [
                    {
                        "geometry": {"coordinates": [[107.5909, 16.4637], [107.595, 16.466], [107.6, 16.47]]},
                        "properties": {
                            "summary": {"distance": 1834.2, "duration": 301.0},
                            "segments": [{"distance": 1834.2, "duration": 301.0}],
                        },
                    }
                ]
            },
        )

    monkeypatch.setattr(routing_service.httpx, "post", fake_post)
    response = client.post("/api/maps/route", json={"points": POINTS, "transportMode": "WALKING"})
    data = response.json()["data"]
    assert calls[0][0].endswith("/foot-walking/geojson")
    assert calls[0][1] == {"coordinates": [[107.5909, 16.4637], [107.6, 16.47]]}
    assert calls[0][2]["Authorization"] == "test-key"
    assert data["provider"] == "openrouteservice"
    assert data["isEstimated"] is False
    assert data["totalDistanceKm"] == 1.83
    assert data["totalTravelMinutes"] == 5
    assert len(data["polyline"]) == 3
    assert data["legs"][0]["to"] == POINTS[1]


def test_route_endpoint_falls_back_when_provider_fails(client, monkeypatch):
    _external_settings(monkeypatch)

    def failing_post(*_args, **_kwargs):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(routing_service.httpx, "post", failing_post)
    response = client.post("/api/maps/route", json={"points": POINTS})
    assert response.json()["data"] == estimate_route(POINTS, "MOTORBIKE")
