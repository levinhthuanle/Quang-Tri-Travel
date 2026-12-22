import pytest

from app.core.cache import invalidate
from app.models import Place, PlaceImage, Restaurant, RestaurantImage, Stay
from app.modules.media.service import find_catalog_image
from app.modules.places.service import PLACES_CACHE, STAYS_CACHE
from tests.factories import make_area, make_restaurant


@pytest.fixture(autouse=True)
def _fresh_cache():
    invalidate(PLACES_CACHE, STAYS_CACHE, "catalog")
    yield
    invalidate(PLACES_CACHE, STAYS_CACHE, "catalog")


def _place(db, area, slug, **kw):
    place = Place(
        area_id=area.id,
        slug=slug,
        name_vi=kw.pop("name_vi", "Cầu Hiền Lương"),
        description_vi="Mô tả " * 80,
        address=kw.pop("address", "Bến Hải, Quảng Trị"),
        latitude=17.0,
        longitude=107.05,
        **kw,
    )
    place.images = [PlaceImage(url="/api/media/catalog/places/x/01.jpg", alt="a", sort_order=0)]
    db.add(place)
    db.flush()
    return place


def test_places_list_filter_search_and_detail(client, db):
    area = make_area(db)
    other = make_area(db)
    _place(db, area, "cau-hien-luong-t")
    _place(db, other, "thanh-co-t", name_vi="Thành Cổ Quảng Trị", address="Phường Quảng Trị")
    stay = Stay(area_id=area.id, slug="ks-gan-cau-t", name="Khách sạn gần cầu", latitude=17.01, longitude=107.05)
    db.add(stay)
    db.flush()

    data = client.get("/api/places").json()["data"]
    slugs = {p["slug"] for p in data}
    assert {"cau-hien-luong-t", "thanh-co-t"} <= slugs
    assert client.get(f"/api/places?area={other.slug}").json()["data"][0]["slug"] == "thanh-co-t"
    found = client.get("/api/places?q=hien luong").json()["data"]
    assert [p["slug"] for p in found if p["slug"].endswith("-t")] == ["cau-hien-luong-t"]
    card = next(p for p in data if p["slug"] == "cau-hien-luong-t")
    assert card["excerptVi"].endswith("…") and len(card["excerptVi"]) <= 221
    detail = client.get("/api/places/cau-hien-luong-t").json()["data"]
    assert detail["descriptionVi"].startswith("Mô tả")
    assert [s["slug"] for s in detail["nearbyStays"]] == ["ks-gan-cau-t"]
    assert client.get("/api/places/khong-co").json()["error"]["code"] == "NOT_FOUND"


def test_stay_detail_links_its_restaurant(client, db):
    area = make_area(db)
    stay = Stay(area_id=area.id, slug="eo-bien-t", name="Eo biển xanh", services=["lodging", "dining"])
    db.add(stay)
    db.flush()
    make_restaurant(db, area, slug="eo-bien-t-nha-hang", stay_id=stay.id)
    data = client.get("/api/stays/eo-bien-t").json()["data"]
    assert data["services"] == ["lodging", "dining"]
    assert data["restaurantSlug"] == "eo-bien-t-nha-hang"
    assert client.get(f"/api/stays?area={area.slug}").json()["data"][0]["slug"] == "eo-bien-t"


def test_restaurant_without_prices_and_menu_images(client, db):
    area = make_area(db)
    restaurant = make_restaurant(db, area, slug="quan-that-t", has_price_info=False, phone="0900000000")
    restaurant.images = [
        RestaurantImage(url="/m/1.jpg", alt="menu", sort_order=0, kind="menu"),
        RestaurantImage(url="/p/1.jpg", alt="photo", sort_order=1, kind="photo"),
    ]
    db.flush()
    detail = client.get("/api/restaurants/quan-that-t").json()["data"]
    assert detail["hasPriceInfo"] is False and detail["phone"] == "0900000000"
    assert [i["url"] for i in detail["images"]] == ["/p/1.jpg"]
    assert [i["url"] for i in detail["menuImages"]] == ["/m/1.jpg"]
    card = next(r for r in client.get(f"/api/restaurants?area={area.slug}").json()["data"]["items"])
    assert card["images"][0]["url"] == "/p/1.jpg"  # a photo wins over a menu page
    filtered = client.get(f"/api/restaurants?area={area.slug}&priceRange=MODERATE").json()["data"]["items"]
    assert filtered == []  # unknown prices never match a price filter
    assert db.get(Restaurant, restaurant.id).has_price_info is False


def test_catalog_image_path_is_confined():
    assert find_catalog_image("../../backend/.env") is None
    assert find_catalog_image("places/nope.txt") is None
