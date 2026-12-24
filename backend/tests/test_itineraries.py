"""Itineraries: normalizedTravelMinutes case of ui-metadata.test.ts @ 33cca9a + every /food-tours endpoint."""

from datetime import timedelta

from sqlalchemy import func, select

from app.models import FoodTour, OpeningHour, TourStatus, User
from app.modules.itineraries import list_user_food_tours, normalized_travel_minutes, with_tour_summary
from tests.factories import make_area, make_restaurant, make_user

# --- ui-metadata.test.ts -------------------------------------------------------------------------------------


def test_normalizes_stale_tour_travel_totals_from_saved_leg_distances():
    tour = with_tour_summary(
        {
            "id": "tour-with-stale-time",
            "totalDistanceKm": 3.15,
            "totalTravelMinutes": 1,
            "transportMode": "WALKING",
            "stops": [{"distanceFromPreviousKm": 3.15, "estimatedTravelMinutes": 0}],
        }
    )
    assert tour["totalTravelMinutes"] == 27
    assert tour["summary"]["totalTravelMinutes"] == tour["totalTravelMinutes"]


def test_adds_tour_summary():
    tour = with_tour_summary(
        {"id": "tour-1", "totalCost": 120000, "totalDistanceKm": 4.5, "totalTravelMinutes": 45, "stops": [{}]}
    )
    assert tour["summary"] == {
        "totalCost": 120000,
        "totalDistanceKm": 4.5,
        "totalTravelMinutes": 45,
        "stopCount": 1,
        "placeStops": 0,
        "unknownCostStops": 0,
    }


def test_normalized_travel_minutes_keeps_larger_stored_total_and_maps_public_transit():
    assert normalized_travel_minutes({"totalTravelMinutes": 99, "transportMode": "CAR", "stops": [{}]}) == 99
    assert normalized_travel_minutes({"totalTravelMinutes": 5}) == 5
    stops = [{"distanceFromPreviousKm": 12, "estimatedTravelMinutes": 0}]
    assert normalized_travel_minutes({"totalTravelMinutes": 0, "transportMode": "PUBLIC_TRANSIT", "stops": stops}) == 30


# --- helpers -------------------------------------------------------------------------------------------------

START = {"startLatitude": 17.0, "startLongitude": 106.8, "startAt": "2026-07-27T07:30:00+07:00", "budget": 500_000}


def open_all_week(restaurant):
    restaurant.opening_hours = [
        OpeningHour(day_of_week=day, open_time="06:00", close_time="23:00", is_closed=False) for day in range(7)
    ]
    return restaurant


def area_with_places(db, count=4):
    area = make_area(db)
    tags = [["breakfast", "noodle"], ["lunch"], ["snack"], ["dinner"]]
    places = [
        open_all_week(make_restaurant(db, area, tags=tags[i % 4], latitude=17.0 + 0.005 * (i + 1)))
        for i in range(count)
    ]
    db.flush()
    return area, places


def create_tour(test_client, area, **extra):
    response = test_client.post("/api/food-tours", json={**START, "areaSlug": area.slug, **extra})
    assert response.status_code == 201, response.text
    return response.json()["data"]


def tour_count(db):
    return db.scalar(select(func.count()).select_from(FoodTour))


# --- POST /food-tours ----------------------------------------------------------------------------------------


def test_guest_can_generate_and_save_a_tour(guest_client, db):
    area, places = area_with_places(db)
    data = create_tour(guest_client, area, title="  Ăn sáng Đông Hà  ", transportMode="PUBLIC_TRANSIT")
    tour, result = data["tour"], data["result"]

    assert set(result) == {"stops", "summary", "warnings", "warningCodes"}
    assert tour["title"] == "Ăn sáng Đông Hà"
    assert tour["transportMode"] == "PUBLIC_TRANSIT"
    assert tour["status"] == "SAVED"
    assert tour["areaId"] == area.id
    assert tour["startAt"] == "2026-07-27T00:30:00.000Z"
    assert tour["preferences"] == {
        "preferences": [],
        "vegetarian": False,
        "allergies": [],
        "desiredStops": 4,
        "maxDistanceKm": 15,
        "mealTypes": ["BREAKFAST", "LUNCH", "SNACK", "DINNER"],
    }
    assert tour["area"] == {
        "id": area.id,
        "slug": area.slug,
        "nameVi": area.name_vi,
        "nameEn": area.name_en,
        "coverImageUrl": area.cover_image_url,
        "coverImageAlt": area.cover_image_alt,
        "coverImageCredit": None,
    }
    assert len(tour["stops"]) == 4
    assert [stop["stopOrder"] for stop in tour["stops"]] == [1, 2, 3, 4]
    assert tour["totalCost"] == result["summary"]["totalCost"]
    assert tour["summary"] == {
        "totalCost": tour["totalCost"],
        "totalDistanceKm": tour["totalDistanceKm"],
        "totalTravelMinutes": tour["totalTravelMinutes"],
        "stopCount": 4,
        "placeStops": 0,
        "unknownCostStops": 0,
    }
    stop = tour["stops"][0]
    assert stop["plannedArrivalAt"] == result["stops"][0]["plannedArrivalAt"]
    assert stop["restaurant"]["id"] == result["stops"][0]["restaurant"]["id"]
    assert len(stop["restaurant"]["images"]) == 1
    assert stop["restaurant"]["tags"][0]["name"]
    assert "openingHours" not in stop["restaurant"]

    guest = db.get(User, tour["userId"])
    assert guest is not None and guest.is_guest is True
    assert db.get(FoodTour, tour["id"]) is not None


def test_create_requires_a_session(client, db):
    area, _ = area_with_places(db)
    response = client.post("/api/food-tours", json={**START, "areaSlug": area.slug})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHENTICATED"


def test_create_area_not_found(guest_client, db):
    response = guest_client.post("/api/food-tours", json=START)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "AREA_NOT_FOUND"

    response = guest_client.post("/api/food-tours", json={**START, "areaSlug": "no-such-area"})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "AREA_NOT_FOUND"

    inactive = make_area(db, is_active=False)
    response = guest_client.post("/api/food-tours", json={**START, "areaId": inactive.id})
    assert response.json()["error"]["code"] == "AREA_NOT_FOUND"


def test_create_in_an_empty_area(guest_client, db):
    area = make_area(db)
    before = tour_count(db)
    response = guest_client.post("/api/food-tours", json={**START, "areaSlug": area.slug})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "AREA_HAS_NO_STOPS"
    assert tour_count(db) == before


def test_create_no_matching_restaurants(guest_client, db):
    area, _ = area_with_places(db, count=1)
    before = tour_count(db)
    response = guest_client.post("/api/food-tours", json={**START, "areaSlug": area.slug, "budget": 20_000})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "NO_MATCHING_RESTAURANTS"
    assert tour_count(db) == before


def test_create_validation(guest_client, db):
    area, _ = area_with_places(db)
    response = guest_client.post("/api/food-tours", json={**START, "areaSlug": area.slug, "title": " x "})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_FAILED"


def test_create_default_title(login_as, db):
    area, _ = area_with_places(db)
    tour = create_tour(login_as(make_user(db)), area)["tour"]
    assert tour["title"] == "Chuyến đi của tôi"


# --- POST /food-tours/generate -------------------------------------------------------------------------------


def test_generate_preview_saves_nothing(client, db):
    area, places = area_with_places(db)
    before = tour_count(db)
    response = client.post("/api/food-tours/generate", json={**START, "areaId": area.id, "desiredStops": 2})
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["engine"] == "rule-based-weighted-recommendation"
    assert len(data["stops"]) == 2
    assert tour_count(db) == before


# --- GET /food-tours -----------------------------------------------------------------------------------------


def test_list_guest_without_row_is_empty(guest_client):
    response = guest_client.get("/api/food-tours")
    assert response.status_code == 200
    assert response.json()["data"] == []


def test_list_requires_session(client):
    assert client.get("/api/food-tours").status_code == 401


def test_list_own_tours(login_as, db):
    area, _ = area_with_places(db)
    owner, other = make_user(db), make_user(db)
    owner_client = login_as(owner)
    first = create_tour(owner_client, area, title="First trip")["tour"]
    second = create_tour(owner_client, area, title="Second trip", desiredStops=2)["tour"]
    create_tour(login_as(other), area)
    first_row = db.get(FoodTour, first["id"])
    first_row.created_at = first_row.created_at - timedelta(minutes=1)  # avoid same-millisecond ties
    db.flush()

    items = owner_client.get("/api/food-tours").json()["data"]
    assert [item["id"] for item in items] == [second["id"], first["id"]]  # newest first
    item = items[0]
    assert set(item) == {
        "id",
        "title",
        "totalCost",
        "totalDistanceKm",
        "totalTravelMinutes",
        "transportMode",
        "area",
        "stops",
        "_count",
        "summary",
    }
    assert item["_count"] == {"stops": 2}
    assert item["summary"]["stopCount"] == 2
    assert set(item["stops"][0]) == {
        "id",
        "kind",
        "restaurant",
        "place",
        "isCostKnown",
        "distanceFromPreviousKm",
        "estimatedTravelMinutes",
    }
    assert set(item["stops"][0]["restaurant"]) == {"name", "slug"}
    assert item["area"]["slug"] == area.slug
    assert list_user_food_tours(db, owner.id) == items


# --- GET /food-tours/{id} ------------------------------------------------------------------------------------


def test_get_own_tour_and_ownership(login_as, guest_client, db):
    area, _ = area_with_places(db)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area)["tour"]

    response = owner_client.get(f"/api/food-tours/{tour['id']}")
    assert response.status_code == 200
    assert response.json()["data"] == tour

    stranger = login_as(make_user(db))
    response = stranger.get(f"/api/food-tours/{tour['id']}")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert guest_client.get(f"/api/food-tours/{tour['id']}").status_code == 404
    assert owner_client.get("/api/food-tours/missing").status_code == 404


def test_get_normalizes_stale_travel_minutes(login_as, db):
    area, _ = area_with_places(db)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area, transportMode="WALKING", desiredStops=1, mealTypes=["BREAKFAST"])["tour"]
    row = db.get(FoodTour, tour["id"])
    row.total_travel_minutes = 0
    row.stops[0].estimated_travel_minutes = 0
    db.flush()

    data = owner_client.get(f"/api/food-tours/{tour['id']}").json()["data"]
    assert data["totalTravelMinutes"] == tour["stops"][0]["estimatedTravelMinutes"] > 0
    assert data["summary"]["totalTravelMinutes"] == data["totalTravelMinutes"]


# --- POST /food-tours/{id}/clone -----------------------------------------------------------------------------


def test_clone(login_as, db):
    area, _ = area_with_places(db)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area, title="Hue trip")["tour"]

    response = owner_client.post(f"/api/food-tours/{tour['id']}/clone")
    assert response.status_code == 201
    clone = response.json()["data"]
    assert clone["id"] != tour["id"]
    assert clone["title"] == "Hue trip (clone)"
    assert clone["status"] == "SAVED"
    assert clone["preferences"] == tour["preferences"]
    assert [s["restaurantId"] for s in clone["stops"]] == [s["restaurantId"] for s in tour["stops"]]
    assert clone["summary"] == tour["summary"]

    assert login_as(make_user(db)).post(f"/api/food-tours/{tour['id']}/clone").status_code == 404


# --- PATCH /food-tours/{id} ----------------------------------------------------------------------------------


def stop_input(restaurant_id, **extra):
    return {
        "restaurantId": restaurant_id,
        "mealType": "LUNCH",
        "plannedArrivalAt": "2026-07-27T11:30:00+07:00",
        "estimatedMealMinutes": 45,
        "estimatedCost": 70_000,
        "reason": "Ngon",
        **extra,
    }


def test_update_plan_recomputes_legs(login_as, db):
    area, places = area_with_places(db)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area, transportMode="WALKING")["tour"]

    body = {"title": "Edited trip", "stops": [stop_input(places[3].id), stop_input(places[0].id, estimatedCost=30_000)]}
    response = owner_client.patch(f"/api/food-tours/{tour['id']}", json=body)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["title"] == "Edited trip"
    assert [s["restaurantId"] for s in data["stops"]] == [places[3].id, places[0].id]
    assert [s["stopOrder"] for s in data["stops"]] == [1, 2]
    assert data["totalCost"] == 100_000
    assert data["stops"][0]["plannedArrivalAt"] == "2026-07-27T04:30:00.000Z"
    assert data["stops"][0]["distanceFromPreviousKm"] > data["stops"][1]["distanceFromPreviousKm"] > 0
    assert data["totalTravelMinutes"] == sum(s["estimatedTravelMinutes"] for s in data["stops"])
    assert data["summary"]["stopCount"] == 2

    # title is optional and keeps the current one
    response = owner_client.patch(f"/api/food-tours/{tour['id']}", json={"stops": [stop_input(places[1].id)]})
    assert response.json()["data"]["title"] == "Edited trip"


def test_update_plan_rejects_restaurant_from_another_area(login_as, db):
    area, _ = area_with_places(db)
    other_area, other_places = area_with_places(db, count=1)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area)["tour"]

    response = owner_client.patch(f"/api/food-tours/{tour['id']}", json={"stops": [stop_input(other_places[0].id)]})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_TOUR_RESTAURANT"
    assert len(owner_client.get(f"/api/food-tours/{tour['id']}").json()["data"]["stops"]) == 4


def test_update_plan_ownership_and_validation(login_as, db):
    area, places = area_with_places(db)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area)["tour"]

    stranger = login_as(make_user(db))
    response = stranger.patch(f"/api/food-tours/{tour['id']}", json={"stops": [stop_input(places[0].id)]})
    assert response.status_code == 404

    response = owner_client.patch(f"/api/food-tours/{tour['id']}", json={"stops": []})
    assert response.status_code == 422
    response = owner_client.patch(
        f"/api/food-tours/{tour['id']}", json={"stops": [stop_input(places[0].id, estimatedMealMinutes=1)]}
    )
    assert response.status_code == 422


# --- DELETE /food-tours/{id} ---------------------------------------------------------------------------------


def test_delete(login_as, db):
    area, _ = area_with_places(db)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area)["tour"]

    assert login_as(make_user(db)).delete(f"/api/food-tours/{tour['id']}").status_code == 404

    response = owner_client.delete(f"/api/food-tours/{tour['id']}")
    assert response.status_code == 200
    assert response.json()["data"] == {"deleted": True}
    row = db.get(FoodTour, tour["id"])
    assert row.deleted_at is not None and row.status == TourStatus.ARCHIVED
    assert owner_client.get(f"/api/food-tours/{tour['id']}").status_code == 404
    assert owner_client.get("/api/food-tours").json()["data"] == []
    assert owner_client.delete(f"/api/food-tours/{tour['id']}").status_code == 404


# --- place stops + unknown prices (real catalog data) --------------------------------------------------------


def add_place(db, area, slug, latitude=17.012, longitude=106.8, **overrides):
    from app.models import Place

    place = Place(area_id=area.id, slug=slug, name_vi=f"Di tích {slug}", latitude=latitude, longitude=longitude)
    for key, value in overrides.items():
        setattr(place, key, value)
    db.add(place)
    db.flush()
    return place


def test_save_view_list_clone_a_tour_with_place_stops(login_as, db):
    area, restaurants = area_with_places(db)
    for restaurant in restaurants:
        restaurant.has_price_info = False
    place = add_place(db, area, "thanh-co-test")
    db.flush()
    owner_client = login_as(make_user(db))

    data = create_tour(owner_client, area)
    tour = data["tour"]
    kinds = [stop["kind"] for stop in tour["stops"]]
    assert kinds.count("restaurant") == 4 and kinds.count("place") == 1
    assert len(data["result"]["stops"]) == len(tour["stops"])
    visit = next(stop for stop in tour["stops"] if stop["kind"] == "place")
    assert visit["placeId"] == place.id and visit["restaurantId"] is None and visit["restaurant"] is None
    assert visit["mealType"] is None
    assert visit["place"]["slug"] == place.slug and visit["place"]["nameVi"] == place.name_vi
    assert visit["estimatedCost"] == 0 and visit["isCostKnown"] is False
    meal = next(stop for stop in tour["stops"] if stop["kind"] == "restaurant")
    assert meal["isCostKnown"] is False and meal["restaurant"]["hasPriceInfo"] is False
    assert tour["totalCost"] == 0
    assert tour["summary"]["placeStops"] == 1 and tour["summary"]["unknownCostStops"] == 4

    detail = owner_client.get(f"/api/food-tours/{tour['id']}").json()["data"]
    assert detail["stops"] == tour["stops"]

    item = owner_client.get("/api/food-tours").json()["data"][0]
    listed = next(stop for stop in item["stops"] if stop["kind"] == "place")
    assert listed["place"] == {"nameVi": place.name_vi, "nameEn": None, "slug": place.slug}
    assert listed["restaurant"] is None
    assert item["summary"]["stopCount"] == 5 and item["summary"]["unknownCostStops"] == 4

    clone = owner_client.post(f"/api/food-tours/{tour['id']}/clone").json()["data"]
    assert [s["placeId"] for s in clone["stops"]] == [s["placeId"] for s in tour["stops"]]


def place_input(place_id, **extra):
    return {
        "placeId": place_id,
        "plannedArrivalAt": "2026-07-27T09:30:00+07:00",
        "estimatedMealMinutes": 60,
        "estimatedCost": 50_000,
        "reason": "Tham quan",
        **extra,
    }


def test_update_plan_with_a_place_stop(login_as, db):
    area, restaurants = area_with_places(db)
    other_area = make_area(db)
    nearby = add_place(db, other_area, "nearby-site")
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area)["tour"]

    body = {"stops": [stop_input(restaurants[0].id), place_input(nearby.id, mealType="LUNCH")]}
    response = owner_client.patch(f"/api/food-tours/{tour['id']}", json=body)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert [s["kind"] for s in data["stops"]] == ["restaurant", "place"]
    assert data["stops"][1]["mealType"] is None  # sightseeing is not a meal
    assert data["stops"][1]["estimatedCost"] == 0  # and has no price
    assert data["stops"][1]["distanceFromPreviousKm"] > 0
    assert data["totalCost"] == 70_000


def test_update_plan_rejects_bad_place_stops(login_as, db):
    area, restaurants = area_with_places(db)
    hidden = add_place(db, area, "hidden-site", is_active=False)
    owner_client = login_as(make_user(db))
    tour = create_tour(owner_client, area)["tour"]
    url = f"/api/food-tours/{tour['id']}"

    response = owner_client.patch(url, json={"stops": [place_input(hidden.id)]})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_TOUR_PLACE"
    both = {**stop_input(restaurants[0].id), "placeId": hidden.id}
    assert owner_client.patch(url, json={"stops": [both]}).status_code == 422
    neither = {key: value for key, value in stop_input(restaurants[0].id).items() if key != "restaurantId"}
    assert owner_client.patch(url, json={"stops": [neither]}).status_code == 422
    no_meal = {key: value for key, value in stop_input(restaurants[0].id).items() if key != "mealType"}
    assert owner_client.patch(url, json={"stops": [no_meal]}).status_code == 422
