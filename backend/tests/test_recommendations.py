"""Recommendations: budget, opening-hours and engine tests @ 33cca9a + POST /recommendations/generate."""

from datetime import UTC, datetime

from app.models import MenuCategory, MenuItem, OpeningHour
from app.modules.recommendations import (
    ENGINE_NAME,
    VIETNAM_TZ,
    RecommendationInput,
    RecommendationRequest,
    estimate_stop_cost_per_person,
    fits_remaining_budget,
    generate_recommendation,
    has_allergy_conflict,
    is_open_at,
    list_recommendation_candidates,
    score_candidate,
)
from tests.factories import make_area, make_restaurant

# --- budget.test.ts ------------------------------------------------------------------------------------------


def test_estimates_stop_cost_from_min_and_max_price():
    assert estimate_stop_cost_per_person(40_000, 80_000) == 60_000
    assert estimate_stop_cost_per_person(1, 2) == 2  # Math.round(1.5)


def test_rejects_stops_that_exceed_total_group_budget():
    assert (
        fits_remaining_budget(
            current_total_cost=150_000, stop_cost_per_person=80_000, number_of_people=2, total_budget=250_000
        )
        is False
    )


# --- opening-hours.test.ts -----------------------------------------------------------------------------------

MONDAY = datetime.fromisoformat("2026-07-27T10:00:00+07:00")
MONDAY_BREAK = datetime.fromisoformat("2026-07-27T15:00:00+07:00")
MONDAY_NIGHT = datetime.fromisoformat("2026-07-27T23:30:00+07:00")


def test_open_inside_normal_window():
    assert is_open_at([{"dayOfWeek": 1, "openTime": "07:00", "closeTime": "22:00", "isClosed": False}], MONDAY)


def test_closed_during_mid_day_break():
    hours = [
        {
            "dayOfWeek": 1,
            "openTime": "07:00",
            "closeTime": "22:00",
            "breakStart": "14:00",
            "breakEnd": "16:00",
            "isClosed": False,
        }
    ]
    assert is_open_at(hours, MONDAY_BREAK) is False


def test_supports_restaurants_open_past_midnight():
    assert is_open_at([{"dayOfWeek": 1, "openTime": "18:00", "closeTime": "02:00", "isClosed": False}], MONDAY_NIGHT)


def test_opening_hours_use_vietnam_time_whatever_the_input_offset():
    hours = [{"dayOfWeek": 1, "openTime": "07:00", "closeTime": "08:00", "isClosed": False}]
    # 2026-07-27 00:30 UTC is Monday 07:30 in Vietnam.
    assert is_open_at(hours, datetime(2026, 7, 27, 0, 30, tzinfo=UTC))
    assert is_open_at(hours, datetime(2026, 7, 27, 0, 30))  # naive = UTC
    # Sunday 23:30 UTC is Monday 06:30 in Vietnam: before opening.
    assert not is_open_at(hours, datetime(2026, 7, 26, 23, 30, tzinfo=UTC))


def test_closed_day_and_missing_day():
    assert not is_open_at([{"dayOfWeek": 1, "openTime": "07:00", "closeTime": "22:00", "isClosed": True}], MONDAY)
    assert not is_open_at([{"dayOfWeek": 2, "openTime": "07:00", "closeTime": "22:00", "isClosed": False}], MONDAY)
    assert not is_open_at([{"dayOfWeek": 1, "openTime": "07:00", "closeTime": "07:00", "isClosed": False}], MONDAY)


# --- recommendation-engine.test.ts ---------------------------------------------------------------------------


def candidate(**overrides):
    base = {
        "id": "candidate-1",
        "name": "Demo Place",
        "slug": "demo-place",
        "areaId": "area-1",
        "latitude": 16.4638,
        "longitude": 107.591,
        "type": "LOCAL_EATERY",
        "priceRange": "BUDGET",
        "minPrice": 30_000,
        "maxPrice": 60_000,
        "ratingAverage": 4.8,
        "ratingCount": 20,
        "averageMealMinutes": 45,
        "isVegetarianFriendly": True,
        "isSpicy": False,
        "tags": ["breakfast", "local-food", "noodle"],
        "allergens": [],
        "openingHours": [{"dayOfWeek": 1, "openTime": "07:00", "closeTime": "22:00", "isClosed": False}],
    }
    return {**base, **overrides}


def make_input(**overrides) -> RecommendationInput:
    base = {
        "start": {"latitude": 16.4637, "longitude": 107.5909},
        "start_at": datetime.fromisoformat("2026-07-27T07:30:00+07:00"),
        "budget": 500_000,
        "number_of_people": 2,
        "transport_mode": "MOTORBIKE",
        "preferences": ["local-food", "noodle"],
        "vegetarian": False,
        "allergies": [],
        "desired_stops": 2,
        "max_distance_km": 10,
        "meal_types": ["BREAKFAST", "LUNCH"],
    }
    return RecommendationInput(**{**base, **overrides})


def test_detects_allergy_conflicts():
    assert has_allergy_conflict(candidate(allergens=["seafood"]), ["seafood"]) is True
    assert has_allergy_conflict(candidate(allergens=["soy"]), ["seafood"]) is False


def test_scores_preference_matches_higher_than_unrelated_candidates():
    matched = score_candidate(candidate(tags=["local-food", "noodle"]), make_input(), "BREAKFAST")
    unrelated = score_candidate(candidate(tags=["dessert"]), make_input(), "BREAKFAST")
    assert matched.score > unrelated.score


def test_filters_allergy_conflicts_and_returns_eligible_stops():
    result = generate_recommendation(
        make_input(allergies=["seafood"]),
        [
            candidate(id="bad", slug="bad", name="Seafood Place", allergens=["seafood"], ratingAverage=5),
            candidate(id="good", slug="good", name="Noodle Place", allergens=[], ratingAverage=4.5),
            candidate(id="good-2", slug="good-2", name="Lunch Place", tags=["lunch", "local-food"], longitude=107.592),
        ],
    )
    assert len(result["stops"]) == 2
    assert not any(stop["restaurant"]["id"] == "bad" for stop in result["stops"])


def test_returns_warning_when_budget_is_too_low():
    result = generate_recommendation(make_input(budget=40_000), [candidate(id="a")])
    assert len(result["stops"]) == 0
    assert len(result["warnings"]) > 0


def test_includes_travel_time_from_start_to_first_stop():
    result = generate_recommendation(
        make_input(desired_stops=1, meal_types=["BREAKFAST"], transport_mode="WALKING"),
        [candidate(id="far-first-stop", slug="far-first-stop", latitude=16.492, longitude=107.5909)],
    )
    first = result["stops"][0]
    assert first["distanceFromPreviousKm"] > 3
    assert 20 <= first["estimatedTravelMinutes"] <= 30
    assert result["summary"]["totalTravelMinutes"] == first["estimatedTravelMinutes"]


# --- extra engine checks (exact TS semantics) ----------------------------------------------------------------


def test_stop_payload_shape_and_schedule():
    result = generate_recommendation(make_input(), [candidate(id="a"), candidate(id="b", tags=["lunch"])])
    stop = result["stops"][0]
    assert set(stop) == {
        "order",
        "kind",
        "place",
        "isCostKnown",
        "mealType",
        "plannedArrivalAt",
        "restaurant",
        "recommendationScore",
        "estimatedCostPerPerson",
        "estimatedCost",
        "estimatedMealMinutes",
        "estimatedTravelMinutes",
        "distanceFromPreviousKm",
        "reason",
    }
    assert stop["plannedArrivalAt"] == "2026-07-27T00:30:00.000Z"
    assert result["stops"][1]["plannedArrivalAt"] == "2026-07-27T04:30:00.000Z"  # +240 min
    assert stop["estimatedCost"] == stop["estimatedCostPerPerson"] * 2 == 90_000
    assert "Within 10 km range" in stop["reason"]
    assert result["summary"] == {
        "requestedStops": 2,
        "selectedStops": 2,
        "restaurantStops": 2,
        "placeStops": 0,
        "unknownCostStops": 0,
        "totalCost": 180_000,
        "totalDistanceKm": result["summary"]["totalDistanceKm"],
        "totalTravelMinutes": sum(s["estimatedTravelMinutes"] for s in result["stops"]),
        "isRouteEstimated": True,
    }
    assert result["warnings"] == []
    assert result["warningCodes"] == []


def test_diversity_penalty_prefers_a_different_second_stop():
    same = candidate(id="same", tags=["breakfast", "local-food", "noodle"], ratingAverage=4.8)
    different = candidate(id="different", tags=["lunch"], ratingAverage=4.8)
    first = candidate(id="first", tags=["breakfast", "local-food", "noodle"], ratingAverage=5)
    result = generate_recommendation(make_input(preferences=[]), [first, same, different])
    assert {stop["restaurant"]["id"] for stop in result["stops"]} == {"first", "different"}


def test_skips_closed_restaurants_and_far_ones():
    closed = candidate(
        id="closed", openingHours=[{"dayOfWeek": 1, "openTime": "07:00", "closeTime": "22:00", "isClosed": True}]
    )
    far = candidate(id="far", latitude=17.5)
    result = generate_recommendation(make_input(desired_stops=1, meal_types=["BREAKFAST"]), [closed, far])
    assert result["stops"] == []


def test_vegetarian_filter():
    meat = candidate(id="meat", isVegetarianFriendly=False)
    veg = candidate(id="veg", isVegetarianFriendly=True)
    result = generate_recommendation(make_input(vegetarian=True, desired_stops=2), [meat, veg])
    assert [stop["restaurant"]["id"] for stop in result["stops"]] == ["veg"]
    assert "Vegetarian friendly" in result["stops"][0]["reason"]


def test_stops_follow_the_meal_slots_they_were_chosen_for():
    # Each restaurant stays at the meal it was picked for (no re-ordering by distance after the pick).
    lunch = candidate(id="lunch", tags=["lunch"], latitude=16.4640, ratingAverage=3)
    breakfast = candidate(id="breakfast", tags=["breakfast", "noodle", "local-food"], latitude=16.47, ratingAverage=5)
    result = generate_recommendation(make_input(), [lunch, breakfast])
    assert [stop["restaurant"]["id"] for stop in result["stops"]] == ["breakfast", "lunch"]
    assert [stop["mealType"] for stop in result["stops"]] == ["BREAKFAST", "LUNCH"]


def test_a_skipped_meal_keeps_the_next_meal_at_its_own_time():
    lunch_only = candidate(
        id="lunch", openingHours=[{"dayOfWeek": 1, "openTime": "11:00", "closeTime": "13:00", "isClosed": False}]
    )
    result = generate_recommendation(make_input(), [lunch_only])
    assert [stop["mealType"] for stop in result["stops"]] == ["LUNCH"]
    assert result["stops"][0]["plannedArrivalAt"] == "2026-07-27T04:30:00.000Z"


# --- schema --------------------------------------------------------------------------------------------------


def test_request_schema_defaults_and_dates():
    body = RecommendationRequest.model_validate(
        {"startLatitude": 16, "startLongitude": 107, "startAt": "2026-07-27T07:30", "budget": 200_000}
    )
    assert body.start_at == datetime(2026, 7, 27, 7, 30, tzinfo=VIETNAM_TZ)  # naive = Vietnam local time
    assert body.start_address == "Demo start point"
    assert body.desired_stops == 4
    assert [str(meal) for meal in body.meal_types] == ["BREAKFAST", "LUNCH", "SNACK", "DINNER"]
    assert body.max_distance_km == 15
    assert str(body.transport_mode) == "MOTORBIKE"

    utc = RecommendationRequest.model_validate(
        {"startLatitude": 16, "startLongitude": 107, "startAt": "2026-07-27T00:30:00.000Z", "budget": 200_000}
    )
    assert utc.start_at == body.start_at
    epoch = RecommendationRequest.model_validate(
        {"startLatitude": 16, "startLongitude": 107, "startAt": int(body.start_at.timestamp() * 1000), "budget": 20_000}
    )
    assert epoch.start_at == body.start_at


# --- DB candidates + API -------------------------------------------------------------------------------------


def open_all_week(restaurant, open_time="06:00", close_time="23:00"):
    restaurant.opening_hours = [
        OpeningHour(day_of_week=day, open_time=open_time, close_time=close_time, is_closed=False) for day in range(7)
    ]


def add_menu(restaurant, allergens):
    restaurant.menu_categories = [
        MenuCategory(name="Món", items=[MenuItem(name="Món", description="", price=30_000, allergens=allergens)])
    ]


START = {"startLatitude": 17.0, "startLongitude": 106.8, "startAt": "2026-07-27T07:30:00+07:00"}


def test_list_candidates_maps_rows_and_filters_by_area(db):
    area, other = make_area(db), make_area(db)
    restaurant = make_restaurant(db, area, tags=["noodle", "breakfast"])
    open_all_week(restaurant)
    add_menu(restaurant, ["Seafood", "Peanut", 3])
    make_restaurant(db, other)
    make_restaurant(db, area, is_active=False)
    db.flush()

    by_id = list_recommendation_candidates(db, area_id=area.id)
    by_slug = list_recommendation_candidates(db, area_slug=area.slug)
    assert [item["id"] for item in by_id] == [restaurant.id]
    assert by_slug == by_id
    item = by_id[0]
    assert item["allergens"] == ["seafood", "peanut"]
    assert sorted(item["tags"]) == ["breakfast", "noodle"]
    assert item["type"] == "LOCAL_EATERY"
    assert item["openingHours"][0] == {
        "dayOfWeek": 0,
        "openTime": "06:00",
        "closeTime": "23:00",
        "breakStart": None,
        "breakEnd": None,
        "isClosed": False,
    }


def test_generate_endpoint(client, db):
    area = make_area(db)
    for tags in (["breakfast", "noodle"], ["lunch"], ["snack"], ["dinner"]):
        open_all_week(make_restaurant(db, area, tags=tags))
    seafood = make_restaurant(db, area, tags=["breakfast"])
    open_all_week(seafood)
    add_menu(seafood, ["seafood"])
    db.flush()

    response = client.post(
        "/api/recommendations/generate",
        json={**START, "areaSlug": area.slug, "budget": 500_000, "allergies": ["Seafood"]},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["engine"] == ENGINE_NAME
    assert set(data) == {"engine", "stops", "summary", "warnings", "warningCodes"}
    assert data["summary"]["selectedStops"] == 4
    assert seafood.id not in {stop["restaurant"]["id"] for stop in data["stops"]}
    assert all(stop["restaurant"]["areaId"] == area.id for stop in data["stops"])


def test_generate_endpoint_maps_public_transit_to_motorbike(client, db):
    area = make_area(db)
    open_all_week(make_restaurant(db, area, latitude=17.02))
    db.flush()
    payload = {**START, "areaId": area.id, "budget": 500_000, "desiredStops": 1}
    transit = client.post("/api/recommendations/generate", json={**payload, "transportMode": "PUBLIC_TRANSIT"})
    motorbike = client.post("/api/recommendations/generate", json={**payload, "transportMode": "MOTORBIKE"})
    assert transit.status_code == 200
    assert transit.json()["data"] == motorbike.json()["data"]


def test_generate_endpoint_validation(client):
    response = client.post("/api/recommendations/generate", json={**START, "budget": 10_000})
    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "VALIDATION_FAILED"
    assert "budget" in body["error"]["fields"]

    response = client.post("/api/recommendations/generate", json={**START, "budget": 100_000, "mealTypes": []})
    assert response.status_code == 422
    response = client.post("/api/recommendations/generate", json={**START, "budget": "100000"})
    assert response.status_code == 422


# --- real catalog data: unknown prices / ratings / hours, tourist places ---------------------------------------


def real_restaurant(**overrides):
    """Like the imported catalog: no price, no rating, no tags, no opening hours."""
    return candidate(
        **{
            "hasPriceInfo": False,
            "minPrice": 0,
            "maxPrice": 0,
            "ratingAverage": 0,
            "ratingCount": 0,
            "tags": [],
            "openingHours": [],
            "type": "RESTAURANT",
            **overrides,
        }
    )


def tourist_place(id_, latitude=16.47, longitude=107.60, **overrides):
    return {
        "id": id_,
        "slug": id_,
        "nameVi": f"Địa điểm {id_}",
        "nameEn": None,
        "areaId": "area-1",
        "address": "",
        "latitude": latitude,
        "longitude": longitude,
        "image": None,
        **overrides,
    }


def test_unknown_price_restaurants_stay_eligible_and_are_not_budgeted():
    result = generate_recommendation(
        make_input(budget=20_000, preferences=[]),
        [real_restaurant(id="a", type="CAFE"), real_restaurant(id="b", longitude=107.592)],
    )
    assert len(result["stops"]) == 2
    for stop in result["stops"]:
        assert stop["kind"] == "restaurant"
        assert stop["isCostKnown"] is False
        assert stop["estimatedCost"] == stop["estimatedCostPerPerson"] == 0
        assert "Price not listed yet" in stop["reason"]
        assert "Fits budget" not in stop["reason"]
    assert result["summary"]["totalCost"] == 0
    assert result["summary"]["unknownCostStops"] == 2
    assert result["warningCodes"] == ["UNKNOWN_PRICES"]


def test_missing_rating_scores_neutral_not_zero():
    data = make_input(preferences=[])
    unrated = score_candidate(real_restaurant(), data, "LUNCH")
    badly_rated = score_candidate(real_restaurant(ratingAverage=1, ratingCount=3), data, "LUNCH")
    well_rated = score_candidate(real_restaurant(ratingAverage=4.8, ratingCount=30), data, "LUNCH")
    assert badly_rated.score < unrated.score < well_rated.score


def test_untagged_restaurants_match_meals_by_type():
    data = make_input(preferences=[])
    cafe = score_candidate(real_restaurant(type="CAFE"), data, "BREAKFAST")
    restaurant = score_candidate(real_restaurant(type="RESTAURANT"), data, "BREAKFAST")
    assert cafe.score > restaurant.score
    assert "Good fit for breakfast" in cafe.reasons


def test_places_are_slotted_between_meals():
    result = generate_recommendation(
        make_input(preferences=[]),
        [real_restaurant(id="breakfast", type="CAFE"), real_restaurant(id="lunch", longitude=107.595)],
        [tourist_place("citadel"), tourist_place("far-away", latitude=17.5)],
    )
    assert [stop["kind"] for stop in result["stops"]] == ["restaurant", "place", "restaurant"]
    assert [stop["order"] for stop in result["stops"]] == [1, 2, 3]
    visit = result["stops"][1]
    assert visit["place"]["id"] == "citadel"
    assert visit["restaurant"] is None and visit["mealType"] is None
    assert visit["estimatedCost"] == 0 and visit["recommendationScore"] is None
    assert visit["reason"] == "Sightseeing between meals"
    assert result["stops"][0]["plannedArrivalAt"] < visit["plannedArrivalAt"] < result["stops"][2]["plannedArrivalAt"]
    assert visit["distanceFromPreviousKm"] > 0
    assert result["summary"]["placeStops"] == 1 and result["summary"]["restaurantStops"] == 2
    assert result["summary"]["totalTravelMinutes"] == sum(s["estimatedTravelMinutes"] for s in result["stops"])


def test_a_place_only_day_when_the_area_has_no_restaurants():
    result = generate_recommendation(make_input(desired_stops=4), [], [tourist_place("a"), tourist_place("b", 16.48)])
    assert [stop["kind"] for stop in result["stops"]] == ["place", "place"]
    assert result["stops"][0]["plannedArrivalAt"] == "2026-07-27T00:30:00.000Z"
    assert result["stops"][1]["plannedArrivalAt"] > result["stops"][0]["plannedArrivalAt"]
    assert result["warningCodes"] == ["NO_RESTAURANTS_IN_AREA"]


def test_empty_area_warning():
    result = generate_recommendation(make_input(), [], [tourist_place("too-far", latitude=18.0)])
    assert result["stops"] == []
    assert result["warningCodes"] == ["AREA_HAS_NO_STOPS"]
    assert result["warnings"] == ["No restaurants or tourist places were found in or near this area yet."]


def test_unknown_opening_hours_do_not_close_a_restaurant():
    result = generate_recommendation(make_input(desired_stops=1, meal_types=["BREAKFAST"]), [real_restaurant()])
    assert len(result["stops"]) == 1


def make_place(db, area, **overrides):
    from app.models import Place, PlaceImage

    place = Place(
        area_id=area.id,
        slug=overrides.pop("slug", f"place-{area.slug}-{overrides.get('latitude', 0)}"),
        name_vi=overrides.pop("name_vi", "Thành cổ"),
        latitude=overrides.pop("latitude", 17.01),
        longitude=overrides.pop("longitude", 106.81),
        **overrides,
    )
    place.images = [PlaceImage(url="/media/places/a.jpg", alt="Ảnh", sort_order=0)]
    db.add(place)
    db.flush()
    return place


def test_generate_endpoint_mixes_unknown_price_restaurants_and_places(client, db):
    area = make_area(db)
    for index, kind in enumerate(("CAFE", "RESTAURANT", "STREET_FOOD", "RESTAURANT")):
        make_restaurant(
            db, area, type=kind, tags=[], has_price_info=False, rating_average=0, rating_count=0,
            latitude=17.0 + index * 0.004,
        )  # fmt: skip
    place = make_place(db, area, slug="thanh-co", latitude=17.006)
    make_place(db, area, slug="no-coords", latitude=None, longitude=None)
    db.flush()

    response = client.post("/api/food-tours/generate", json={**START, "areaSlug": area.slug, "budget": 20_000})
    assert response.status_code == 200
    data = response.json()["data"]
    kinds = [stop["kind"] for stop in data["stops"]]
    assert kinds.count("restaurant") == 4
    assert kinds.count("place") == 1
    visit = next(stop for stop in data["stops"] if stop["kind"] == "place")
    assert visit["place"]["slug"] == place.slug
    assert visit["place"]["image"] == {"url": "/media/places/a.jpg", "alt": "Ảnh"}
    assert data["summary"]["totalCost"] == 0
    assert "UNKNOWN_PRICES" in data["warningCodes"]
