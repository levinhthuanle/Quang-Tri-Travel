import pytest

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, invalidate
from app.modules.areas import list_active_areas
from tests.factories import make_area


@pytest.fixture(autouse=True)
def _fresh_cache():
    invalidate(AREAS_CACHE, CATALOG_CACHE)
    yield
    invalidate(AREAS_CACHE, CATALOG_CACHE)


PUBLIC_AREA_KEYS = {
    "id",
    "slug",
    "nameVi",
    "nameEn",
    "summaryVi",
    "summaryEn",
    "coverImageUrl",
    "coverImageAlt",
    "coverImageCredit",
    "latitude",
    "longitude",
    "sortOrder",
    "isFeatured",
    "catalogCounts",
}


def _area_with_order(db, sort_order, **overrides):
    # make_area() always assigns its own sort_order (it cannot be overridden), so set it afterwards.
    area = make_area(db, **overrides)
    area.sort_order = sort_order
    db.flush()
    return area


def test_lists_active_areas_ordered_by_sort_order_then_name(client, db):
    second = _area_with_order(db, 2, name_vi="Bờ biển")
    first_b = _area_with_order(db, 1, name_vi="Đông Hà")
    first_a = _area_with_order(db, 1, name_vi="Cồn Cỏ")
    _area_with_order(db, 0, is_active=False)

    response = client.get("/api/areas")

    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert [area["id"] for area in body["data"]] == [first_a.id, first_b.id, second.id]
    assert set(body["data"][0]) == PUBLIC_AREA_KEYS
    assert body["data"][0]["nameEn"] == first_a.name_en


def test_areas_are_cached_until_invalidated(client, db):
    make_area(db)
    assert len(client.get("/api/areas").json()["data"]) == 1

    make_area(db)
    assert len(list_active_areas(db)) == 1  # served from the cache

    invalidate(AREAS_CACHE)
    assert len(client.get("/api/areas").json()["data"]) == 2


def test_areas_count_what_the_trip_planner_can_use(client, db):
    from app.models import Place
    from tests.factories import make_restaurant

    area, empty = make_area(db), make_area(db)
    make_restaurant(db, area)
    make_restaurant(db, area, is_active=False)
    db.add_all(
        [
            Place(area_id=area.id, slug=f"p1-{area.slug}", name_vi="A", latitude=17.0, longitude=107.0),
            Place(area_id=area.id, slug=f"p2-{area.slug}", name_vi="B"),  # no location: not routable
        ]
    )
    db.flush()

    counts = {item["id"]: item["catalogCounts"] for item in client.get("/api/areas").json()["data"]}
    assert counts[area.id] == {"restaurants": 1, "places": 1}
    assert counts[empty.id] == {"restaurants": 0, "places": 0}


def test_empty_when_no_areas(client):
    assert client.get("/api/areas").json() == {"ok": True, "data": []}
