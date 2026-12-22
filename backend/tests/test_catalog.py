from datetime import datetime, timedelta

import pytest
from pydantic import ValidationError

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, invalidate
from app.models import (
    Favorite,
    MenuCategory,
    MenuItem,
    OpeningHour,
    PriceRange,
    RestaurantType,
    Review,
    ReviewStatus,
)
from app.modules.catalog import RestaurantListQuery, ReviewListQuery, filter_restaurant_catalog, vi_sort_key
from tests.factories import make_area, make_restaurant, make_user


@pytest.fixture(autouse=True)
def _fresh_cache():
    invalidate(AREAS_CACHE, CATALOG_CACHE)
    yield
    invalidate(AREAS_CACHE, CATALOG_CACHE)


def _area(slug: str, name: str) -> dict:
    return {
        "id": slug,
        "slug": slug,
        "nameVi": name,
        "nameEn": None,
        "coverImageUrl": f"/images/areas/{slug}/cover.jpg",
        "coverImageAlt": name,
        "coverImageCredit": None,
    }


CATALOG = [
    {
        "id": "pho",
        "name": "Pho Old Quarter",
        "slug": "pho-old-quarter",
        "description": "Traditional beef noodle soup",
        "address": "Ha Noi",
        "latitude": 21.03,
        "longitude": 105.85,
        "type": "LOCAL_EATERY",
        "priceRange": "BUDGET",
        "minPrice": 40_000,
        "maxPrice": 70_000,
        "ratingAverage": 4.8,
        "ratingCount": 20,
        "isVegetarianFriendly": False,
        "isSpicy": False,
        "averageMealMinutes": 40,
        "isDemo": True,
        "area": _area("dong-hoi-nhat-le", "Đồng Hới – Nhật Lệ"),
        "images": [],
        "tags": [{"name": "breakfast"}, {"name": "noodles"}],
    },
    {
        "id": "garden",
        "name": "Garden Kitchen",
        "slug": "garden-kitchen",
        "description": "Seasonal plant-based dishes",
        "address": "Da Lat",
        "latitude": 11.94,
        "longitude": 108.44,
        "type": "RESTAURANT",
        "priceRange": "MODERATE",
        "minPrice": 80_000,
        "maxPrice": 160_000,
        "ratingAverage": 4.5,
        "ratingCount": 12,
        "isVegetarianFriendly": True,
        "isSpicy": True,
        "averageMealMinutes": 55,
        "isDemo": True,
        "area": _area("phong-nha-ke-bang", "Phong Nha – Kẻ Bàng"),
        "images": [],
        "tags": [{"name": "vegetarian"}, {"name": "dinner"}],
    },
]


# --- filterRestaurantCatalog (restaurant-service.test.ts) ---


def test_filter_matches_text_in_tags_without_case_sensitivity():
    query = RestaurantListQuery.model_validate({"q": "NOODLES"})
    assert [r["id"] for r in filter_restaurant_catalog(CATALOG, query)] == ["pho"]


def test_filter_combines_area_enum_boolean_and_rating_filters():
    query = RestaurantListQuery.model_validate(
        {
            "area": "phong-nha-ke-bang",
            "type": "RESTAURANT",
            "priceRange": "MODERATE",
            "vegetarian": "true",
            "spicy": "true",
            "minRating": "4.5",
        }
    )
    assert [r["id"] for r in filter_restaurant_catalog(CATALOG, query)] == ["garden"]


def test_filter_boolean_false_and_search_in_description():
    assert [
        r["id"] for r in filter_restaurant_catalog(CATALOG, RestaurantListQuery.model_validate({"vegetarian": "false"}))
    ] == ["pho"]
    assert [
        r["id"] for r in filter_restaurant_catalog(CATALOG, RestaurantListQuery.model_validate({"q": "  plant-BASED "}))
    ] == ["garden"]


# --- restaurantListQuerySchema (restaurant-schemas.test.ts) ---


def test_schema_treats_empty_filter_values_as_omitted():
    query = RestaurantListQuery.model_validate(
        {
            "q": "pho",
            "area": "phong-nha-ke-bang",
            "type": "",
            "priceRange": "",
            "minRating": "",
            "page": "",
            "limit": "",
            "vegetarian": "",
        }
    )
    assert query.q == "pho"
    assert query.area == "phong-nha-ke-bang"
    assert query.type is None
    assert query.price_range is None
    assert query.min_rating is None
    assert query.vegetarian is None
    assert query.page == 1
    assert query.limit == 12


def test_schema_ignores_a_malformed_area_slug():
    assert RestaurantListQuery.model_validate({"area": "Đồng Hới!"}).area == ""
    assert RestaurantListQuery.model_validate({"area": "a" * 81}).area == ""
    assert RestaurantListQuery.model_validate({"area": "  dong-ha  "}).area == "dong-ha"


@pytest.mark.parametrize(
    "params",
    [{"q": "x" * 101}, {"type": "BAR"}, {"minRating": "6"}, {"minRating": "abc"}, {"page": "0"}, {"limit": "49"}],
)
def test_schema_rejects_out_of_range_values(params):
    with pytest.raises(ValidationError):
        RestaurantListQuery.model_validate(params)


def test_review_query_schema_limits():
    assert ReviewListQuery.model_validate({}).model_dump() == {"page": 1, "limit": 10, "status": ReviewStatus.PUBLISHED}
    for params in ({"limit": "51"}, {"page": "0"}, {"status": "NOPE"}):
        with pytest.raises(ValidationError):
            ReviewListQuery.model_validate(params)


def test_vietnamese_sort_key_approximates_locale_compare():
    words = ["Đông Hà", "Dakrông", "Bến Hải", "Ăn vặt", "An Lợi", "Cồn Cỏ", "Âu Cơ", "Bàu Tró"]
    assert sorted(words, key=vi_sort_key) == [
        "An Lợi",
        "Ăn vặt",
        "Âu Cơ",
        "Bàu Tró",
        "Bến Hải",
        "Cồn Cỏ",
        "Dakrông",
        "Đông Hà",
    ]


# --- API ---


def test_list_restaurants_paginates_and_orders_by_rating(client, db):
    area = make_area(db)
    low = make_restaurant(db, area, rating_average=3.0)
    top = make_restaurant(db, area, rating_average=4.9, rating_count=5)
    top_more = make_restaurant(db, area, rating_average=4.9, rating_count=50)
    make_restaurant(db, area, is_active=False)
    make_restaurant(db, area, deleted_at=datetime(2026, 1, 1))

    body = client.get("/api/restaurants", params={"limit": 2}).json()
    assert body["ok"] is True
    assert [item["id"] for item in body["data"]["items"]] == [top_more.id, top.id]
    assert body["data"]["pagination"] == {"page": 1, "limit": 2, "total": 3, "totalPages": 2}

    page2 = client.get("/api/restaurants", params={"limit": 2, "page": 2}).json()["data"]
    assert [item["id"] for item in page2["items"]] == [low.id]

    empty = client.get("/api/restaurants", params={"q": "nothing-matches"}).json()["data"]
    assert empty == {"items": [], "pagination": {"page": 1, "limit": 12, "total": 0, "totalPages": 1}}


def test_list_restaurants_card_shape(client, db):
    area = make_area(db)
    restaurant = make_restaurant(db, area, tags=["street-food", "breakfast"])
    item = client.get("/api/restaurants").json()["data"]["items"][0]
    assert item["id"] == restaurant.id
    assert item["type"] == "LOCAL_EATERY"
    assert item["priceRange"] == "BUDGET"
    assert item["tags"] == [{"name": "breakfast"}, {"name": "street-food"}]
    assert item["images"] == [{"url": "/images/demo/food/Pho%20Bo.jpg", "alt": "Phở"}]
    assert item["area"] == {
        "id": area.id,
        "slug": area.slug,
        "nameVi": area.name_vi,
        "nameEn": area.name_en,
        "coverImageUrl": area.cover_image_url,
        "coverImageAlt": area.cover_image_alt,
        "coverImageCredit": None,
    }
    assert "image" not in item and "displayName" not in item  # UI metadata is added by the frontend


def test_list_restaurants_filters(client, db):
    area_a = make_area(db)
    area_b = make_area(db)
    cafe = make_restaurant(db, area_a, name="Cà phê muối", type=RestaurantType.CAFE, price_range=PriceRange.MODERATE)
    spicy = make_restaurant(db, area_b, is_spicy=True, is_vegetarian_friendly=True, rating_average=3.5)

    def ids(params):
        response = client.get("/api/restaurants", params=params)
        assert response.status_code == 200, response.text
        return [item["id"] for item in response.json()["data"]["items"]]

    assert ids({"area": area_b.slug}) == [spicy.id]
    assert ids({"type": "CAFE"}) == [cafe.id]
    assert ids({"priceRange": "MODERATE"}) == [cafe.id]
    assert ids({"spicy": "true"}) == [spicy.id]
    assert ids({"vegetarian": "false"}) == [cafe.id]
    assert ids({"minRating": "4"}) == [cafe.id]
    assert ids({"q": "CÀ PHÊ"}) == [cafe.id]
    assert set(ids({"area": "Bad Slug!", "type": "", "page": ""})) == {cafe.id, spicy.id}


def test_list_restaurants_validation_error(client):
    response = client.get("/api/restaurants", params={"limit": "100"})
    assert response.status_code == 422
    body = response.json()
    assert body["ok"] is False
    assert body["error"]["code"] == "VALIDATION_FAILED"
    assert "limit" in body["error"]["fields"]


def test_catalog_returns_all_active(client, db):
    area = make_area(db)
    restaurants = [make_restaurant(db, area) for _ in range(15)]
    make_restaurant(db, area, is_active=False)
    data = client.get("/api/restaurants/catalog").json()["data"]
    assert {item["id"] for item in data} == {r.id for r in restaurants}


def test_catalog_cache_and_invalidate(client, db):
    area = make_area(db)
    make_restaurant(db, area)
    assert len(client.get("/api/restaurants/catalog").json()["data"]) == 1
    make_restaurant(db, area)
    assert len(client.get("/api/restaurants/catalog").json()["data"]) == 1
    invalidate(CATALOG_CACHE)
    assert len(client.get("/api/restaurants/catalog").json()["data"]) == 2


def test_map_sorts_by_area_name_then_rating_then_name_and_limits(client, db):
    dong_ha = make_area(db, name_vi="Đông Hà")
    con_co = make_area(db, name_vi="Cồn Cỏ")
    a = make_restaurant(db, dong_ha, rating_average=4.0)
    b = make_restaurant(db, con_co, rating_average=3.0, name="Bún")
    c = make_restaurant(db, con_co, rating_average=3.0, name="Bánh")
    d = make_restaurant(db, con_co, rating_average=5.0)

    data = client.get("/api/restaurants/map").json()["data"]
    assert [item["id"] for item in data] == [d.id, c.id, b.id, a.id]

    assert [item["id"] for item in client.get("/api/restaurants/map", params={"limit": 2}).json()["data"]] == [
        d.id,
        c.id,
    ]
    assert client.get("/api/restaurants/map", params={"limit": 0}).status_code == 422
    assert client.get("/api/restaurants/map", params={"limit": 201}).status_code == 422


def _with_detail(db, restaurant, user):
    category = MenuCategory(restaurant_id=restaurant.id, name="Món chính", sort_order=1)
    category.items = [
        MenuItem(name="Bánh ướt", description="", price=30_000, allergens=["gluten"]),
        MenuItem(name="Bánh bèo", description="", price=10_000),
    ]
    db.add_all(
        [
            category,
            MenuCategory(restaurant_id=restaurant.id, name="Đồ uống", sort_order=2),
            OpeningHour(restaurant_id=restaurant.id, day_of_week=2, open_time="06:00", close_time="21:00"),
            OpeningHour(restaurant_id=restaurant.id, day_of_week=1, open_time="06:00", close_time="21:00"),
        ]
    )
    db.flush()


def test_restaurant_detail_by_slug_and_id(client, db):
    area = make_area(db)
    restaurant = make_restaurant(db, area)
    author = make_user(db, full_name="Lan")
    _with_detail(db, restaurant, author)
    base = datetime(2026, 1, 1)
    for i in range(10):
        reviewer = make_user(db)
        db.add(
            Review(
                user_id=reviewer.id,
                restaurant_id=restaurant.id,
                rating=5,
                comment=f"c{i}",
                created_at=base + timedelta(days=i),
            )
        )
    db.add(Review(user_id=author.id, restaurant_id=restaurant.id, rating=1, comment="x", status=ReviewStatus.HIDDEN))
    db.flush()

    body = client.get(f"/api/restaurants/{restaurant.slug}").json()
    data = body["data"]
    assert data["id"] == restaurant.id
    assert data["culturalStory"] == "Câu chuyện"
    assert data["areaId"] == area.id
    assert data["area"]["slug"] == area.slug
    assert [h["dayOfWeek"] for h in data["openingHours"]] == [1, 2]
    assert [c["name"] for c in data["menuCategories"]] == ["Món chính", "Đồ uống"]
    assert [i["price"] for i in data["menuCategories"][0]["items"]] == [10_000, 30_000]
    assert data["menuCategories"][0]["items"][1]["allergens"] == ["gluten"]
    assert len(data["reviews"]) == 8
    assert data["reviews"][0]["comment"] == "c9"
    assert set(data["reviews"][0]["user"]) == {"fullName", "avatarUrl"}
    assert data["reviews"][0]["createdAt"].endswith("Z")
    assert data["images"][0]["sortOrder"] == 1
    assert data["viewer"] == {"isFavorite": False, "ownReview": None}

    assert client.get(f"/api/restaurants/{restaurant.id}").json()["data"]["slug"] == restaurant.slug


def test_restaurant_detail_404(client, db):
    area = make_area(db)
    inactive = make_restaurant(db, area, is_active=False)
    for key in ("missing-slug", inactive.slug):
        response = client.get(f"/api/restaurants/{key}")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"


def test_restaurant_detail_viewer_for_guest_without_row(guest_client, db):
    restaurant = make_restaurant(db, make_area(db))
    data = guest_client.get(f"/api/restaurants/{restaurant.slug}").json()["data"]
    assert data["viewer"] == {"isFavorite": False, "ownReview": None}


def test_restaurant_detail_viewer_for_account(login_as, db):
    restaurant = make_restaurant(db, make_area(db))
    other = make_restaurant(db, restaurant.area)
    user = make_user(db)
    db.add(Favorite(user_id=user.id, restaurant_id=restaurant.id))
    review = Review(user_id=user.id, restaurant_id=restaurant.id, rating=4, comment="Ngon")
    db.add(review)
    db.flush()

    client = login_as(user)
    viewer = client.get(f"/api/restaurants/{restaurant.slug}").json()["data"]["viewer"]
    assert viewer == {
        "isFavorite": True,
        "ownReview": {"id": review.id, "rating": 4, "comment": "Ngon", "status": "PUBLISHED"},
    }
    assert client.get(f"/api/restaurants/{other.slug}").json()["data"]["viewer"] == {
        "isFavorite": False,
        "ownReview": None,
    }


def test_restaurant_menu(client, db):
    restaurant = make_restaurant(db, make_area(db))
    _with_detail(db, restaurant, None)
    data = client.get(f"/api/restaurants/{restaurant.id}/menu").json()["data"]
    assert data["id"] == restaurant.id
    assert data["name"] == restaurant.name
    assert [c["name"] for c in data["menuCategories"]] == ["Món chính", "Đồ uống"]
    assert data["menuCategories"][1]["items"] == []
    assert client.get("/api/restaurants/missing/menu").status_code == 404


def test_restaurant_reviews_published_only_paginated(client, db):
    restaurant = make_restaurant(db, make_area(db))
    base = datetime(2026, 1, 1)
    for i in range(3):
        db.add(
            Review(
                user_id=make_user(db, full_name=f"U{i}").id,
                restaurant_id=restaurant.id,
                rating=5,
                comment=f"c{i}",
                created_at=base + timedelta(days=i),
            )
        )
    db.add(
        Review(user_id=make_user(db).id, restaurant_id=restaurant.id, rating=1, comment="h", status=ReviewStatus.HIDDEN)
    )
    db.add(Review(user_id=make_user(db).id, restaurant_id=restaurant.id, rating=1, comment="d", deleted_at=base))
    db.flush()

    data = client.get(f"/api/restaurants/{restaurant.slug}/reviews", params={"limit": 2, "status": "HIDDEN"}).json()[
        "data"
    ]
    assert data["restaurant"] == {"id": restaurant.id, "name": restaurant.name}
    assert [item["comment"] for item in data["items"]] == ["c2", "c1"]
    assert data["items"][0]["user"] == {"fullName": "U2", "avatarUrl": None}
    assert set(data["items"][0]) == {"id", "rating", "comment", "status", "createdAt", "user"}
    assert data["pagination"] == {"page": 1, "limit": 2, "total": 3, "totalPages": 2}

    page2 = client.get(f"/api/restaurants/{restaurant.slug}/reviews", params={"limit": 2, "page": 2}).json()["data"]
    assert [item["comment"] for item in page2["items"]] == ["c0"]


def test_restaurant_reviews_errors(client, db):
    restaurant = make_restaurant(db, make_area(db))
    assert client.get("/api/restaurants/missing/reviews").status_code == 404
    response = client.get(f"/api/restaurants/{restaurant.slug}/reviews", params={"limit": 51})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_FAILED"
