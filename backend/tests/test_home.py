from datetime import datetime

import pytest

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, invalidate
from app.core.config import Settings, get_settings
from app.models import Favorite, FoodTour, FoodTourStop, MealType, TransportMode
from app.modules.home.selectors import (
    count_by_area,
    filter_visible,
    is_inside_province,
    select_featured,
    select_food_picks,
)
from tests.factories import make_area, make_restaurant, make_user


@pytest.fixture(autouse=True)
def _fresh_cache():
    invalidate(AREAS_CACHE, CATALOG_CACHE)
    yield
    invalidate(AREAS_CACHE, CATALOG_CACHE)


@pytest.fixture()
def show_demo(monkeypatch):
    def set_visible(value: bool) -> None:
        monkeypatch.setattr(get_settings(), "show_demo_data", value)

    return set_visible


def place(id_, rating, count, tags, is_demo=True, area="dong-hoi-nhat-le"):
    return {
        "id": id_,
        "name": id_,
        "ratingAverage": rating,
        "ratingCount": count,
        "tags": [{"name": name} for name in tags],
        "isDemo": is_demo,
        "area": {"slug": area},
    }


# --- home-selectors.test.ts ---


def test_demo_data_hidden_in_production_by_default():
    assert Settings(APP_ENV="development", show_demo_data=None).demo_data_visible is True
    assert Settings(APP_ENV="production", show_demo_data=None).demo_data_visible is False


def test_show_demo_data_overrides_in_both_directions():
    assert Settings(APP_ENV="production", show_demo_data=True).demo_data_visible is True
    assert Settings(APP_ENV="development", show_demo_data=False).demo_data_visible is False


def test_filter_visible_drops_demo_records_when_hidden():
    items = [place("demo", 5, 1, []), place("real", 4, 1, [], is_demo=False)]
    assert [item["id"] for item in filter_visible(items, False)] == ["real"]
    assert len(filter_visible(items, True)) == 2


PLACES = [
    place("pho", 4.2, 10, ["noodle"]),
    place("cafe", 4.9, 30, ["coffee"]),
    place("seafood", 4.9, 12, ["seafood"]),
    place("che", 4.5, 3, ["dessert"]),
    place("banh", 4.6, 8, ["street-food"]),
]


def test_select_featured_ranks_by_rating_then_count():
    assert [item["id"] for item in select_featured(PLACES, 3)] == ["cafe", "seafood", "banh"]


def test_select_featured_breaks_ties_by_name():
    places = [place("Đông", 4, 1, []), place("Dừa", 4, 1, []), place("An", 4, 1, [])]
    assert [item["id"] for item in select_featured(places)] == ["An", "Dừa", "Đông"]


def test_select_food_picks_local_dishes_not_featured():
    assert [item["id"] for item in select_food_picks(PLACES, ["seafood"])] == ["banh", "pho"]


def test_count_by_area():
    counts = count_by_area([place("a", 1, 1, []), place("b", 1, 1, []), place("c", 1, 1, [], True, "dao-con-co")])
    assert counts.get("dong-hoi-nhat-le") == 2
    assert counts.get("dao-con-co") == 1
    assert counts.get("khe-sanh-dakrong") is None


def test_is_inside_province():
    assert is_inside_province(17.0, 106.8)
    assert is_inside_province(16.0, 107.6)
    assert not is_inside_province(21.03, 105.85)
    assert not is_inside_province(17.0, 108.0)


# --- API ---


def test_home_without_session(client, db, show_demo):
    show_demo(True)
    area = make_area(db, name_en=None)
    empty_area = make_area(db)
    featured = [make_restaurant(db, area, rating_average=5.0 - i / 10, tags=["coffee"]) for i in range(5)]
    food = make_restaurant(db, area, rating_average=3.0, tags=["noodle"], is_demo=True)
    make_restaurant(db, area, rating_average=2.0, tags=["dessert"], latitude=21.0, longitude=105.8)

    response = client.get("/api/home")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["showDemoData"] is True
    assert data["personal"] is None
    assert [item["id"] for item in data["featured"]] == [r.id for r in featured]
    assert [item["id"] for item in data["food"]] == [food.id]
    assert len(data["mapPins"]) == 6  # the Hà Nội restaurant is outside the province box
    assert data["mapPins"][0] == {"latitude": 17.0, "longitude": 106.8}

    cards = {card["id"]: card for card in data["areas"]}
    assert cards[area.id]["placeCount"] == 7
    assert cards[empty_area.id]["placeCount"] == 0
    assert cards[area.id]["nameVi"] == area.name_vi
    assert cards[area.id]["nameEn"] is None
    assert {"summaryVi", "summaryEn", "coverImageUrl", "coverImageAlt", "coverImageCredit", "isFeatured"} <= set(
        cards[area.id]
    )


def test_home_hides_demo_data(client, db, show_demo):
    show_demo(False)
    area = make_area(db)
    make_restaurant(db, area, is_demo=True)
    real = make_restaurant(db, area, is_demo=False)

    data = client.get("/api/home").json()["data"]
    assert data["showDemoData"] is False
    assert [item["id"] for item in data["featured"]] == [real.id]
    assert data["areas"][0]["placeCount"] == 1
    assert len(data["mapPins"]) == 1


def test_home_empty_database(client):
    data = client.get("/api/home").json()["data"]
    assert data["areas"] == [] and data["featured"] == [] and data["food"] == [] and data["mapPins"] == []


def test_home_guest_without_row_gets_empty_personal_board(guest_client):
    personal = guest_client.get("/api/home").json()["data"]["personal"]
    assert personal == {"favoriteCount": 0, "tourCount": 0, "latestTour": None}


def _make_tour(db, user, area, restaurant, title, created_at):
    tour = FoodTour(
        user_id=user.id,
        area_id=area.id if area else None,
        title=title,
        start_address="Đông Hà",
        start_latitude=16.8,
        start_longitude=107.1,
        start_at=datetime(2026, 12, 13, 7),
        duration_hours=4,
        number_of_days=1,
        number_of_people=2,
        budget=500_000,
        transport_mode=TransportMode.MOTORBIKE,
        preferences={},
        total_cost=120_000,
        total_distance_km=3.5,
        total_travel_minutes=15,
        created_at=created_at,
    )
    tour.stops = [
        FoodTourStop(
            restaurant_id=restaurant.id,
            stop_order=1,
            meal_type=MealType.BREAKFAST,
            planned_arrival_at=datetime(2026, 12, 13, 7, 30),
            estimated_meal_minutes=30,
            estimated_travel_minutes=15,
            distance_from_previous_km=0,
            estimated_cost=120_000,
            reason="Ngon",
        )
    ]
    db.add(tour)
    db.flush()
    return tour


def test_home_account_personal_board(login_as, db):
    try:
        from app.modules.itineraries import list_user_food_tours  # noqa: F401
    except ImportError:
        pytest.skip("itineraries module not available yet")

    area = make_area(db)
    restaurant = make_restaurant(db, area)
    user = make_user(db)
    db.add(Favorite(user_id=user.id, restaurant_id=restaurant.id))
    _make_tour(db, user, None, restaurant, "Cũ", datetime(2026, 1, 1))
    latest = _make_tour(db, user, area, restaurant, "Mới", datetime(2026, 6, 1))

    personal = login_as(user).get("/api/home").json()["data"]["personal"]
    assert personal["favoriteCount"] == 1
    assert personal["tourCount"] == 2
    tour = personal["latestTour"]
    assert tour["id"] == latest.id
    assert tour["title"] == "Mới"
    assert tour["areaNameVi"] == area.name_vi
    assert tour["areaNameEn"] == area.name_en
    assert tour["coverImageUrl"] == area.cover_image_url
    assert tour["stopCount"] == 1
    assert tour["totalCost"] == 120_000
    assert tour["totalDistanceKm"] == 3.5
    assert tour["totalTravelMinutes"] >= 15


def test_home_account_without_tours(login_as, db):
    try:
        from app.modules.itineraries import list_user_food_tours  # noqa: F401
    except ImportError:
        pytest.skip("itineraries module not available yet")
    user = make_user(db)
    personal = login_as(user).get("/api/home").json()["data"]["personal"]
    assert personal == {"favoriteCount": 0, "tourCount": 0, "latestTour": None}
