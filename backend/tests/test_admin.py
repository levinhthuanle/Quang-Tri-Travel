"""API tests for /admin/* (port of src/modules/admin @ 33cca9a)."""

from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app.core.text import slugify
from app.models import (
    Favorite,
    FoodTour,
    FoodTourStop,
    MealType,
    MenuCategory,
    ModerationAction,
    Restaurant,
    RestaurantImage,
    Review,
    ReviewStatus,
    TransportMode,
    User,
    UserRole,
)
from tests.factories import make_area, make_restaurant, make_user

PNG_DATA_URL = (
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="
)


# ---------------------------------------------------------------- helpers


def make_review(db, user, restaurant, *, rating=4, status=ReviewStatus.PUBLISHED, comment="Ngon tuyệt vời") -> Review:
    review = Review(user_id=user.id, restaurant_id=restaurant.id, rating=rating, comment=comment, status=status)
    db.add(review)
    db.flush()
    return review


def make_tour(db, user, area, restaurants) -> FoodTour:
    now = datetime.now(UTC).replace(tzinfo=None)
    tour = FoodTour(
        user_id=user.id,
        area_id=area.id,
        title="Tour thử",
        start_address="Đông Hà",
        start_latitude=16.8,
        start_longitude=107.1,
        start_at=now,
        duration_hours=4,
        number_of_days=1,
        number_of_people=2,
        budget=500_000,
        transport_mode=TransportMode.MOTORBIKE,
        preferences={},
        total_cost=200_000,
        total_distance_km=3.2,
        total_travel_minutes=20,
    )
    tour.stops = [
        FoodTourStop(
            restaurant_id=restaurant.id,
            stop_order=index + 1,
            meal_type=MealType.LUNCH,
            planned_arrival_at=now,
            estimated_meal_minutes=30,
            estimated_travel_minutes=10,
            distance_from_previous_km=1.0,
            estimated_cost=50_000,
            reason="Gần",
        )
        for index, restaurant in enumerate(restaurants)
    ]
    db.add(tour)
    db.flush()
    return tour


@pytest.fixture()
def admin(db):
    return make_user(db, role=UserRole.ADMIN)


@pytest.fixture()
def admin_client(login_as, admin):
    return login_as(admin)


@pytest.fixture()
def moderator_client(db, login_as):
    return login_as(make_user(db, role=UserRole.MODERATOR))


def create_payload(area, **overrides):
    payload = {
        "areaId": area.id,
        "name": "Bánh Khoái Thử",
        "description": "Bánh khoái giòn rụm",
        "address": "12 Lê Lợi, Đông Hà",
        "latitude": 16.81,
        "longitude": 107.1,
        "type": "LOCAL_EATERY",
        "priceRange": "BUDGET",
        "minPrice": 20000,
        "maxPrice": 40000,
    }
    payload.update(overrides)
    return payload


# ---------------------------------------------------------------- authorization

ADMIN_ONLY = [
    ("get", "/api/admin/dashboard"),
    ("get", "/api/admin/restaurants"),
    ("post", "/api/admin/restaurants"),
    ("patch", "/api/admin/restaurants/x"),
    ("delete", "/api/admin/restaurants/x"),
    ("get", "/api/admin/users"),
    ("patch", "/api/admin/users/x"),
    ("get", "/api/admin/areas"),
]
STAFF = [("get", "/api/admin/reviews"), ("patch", "/api/admin/reviews/x"), ("get", "/api/admin/enums")]


def _call(client, method, path):
    if method in ("post", "patch"):
        return getattr(client, method)(path, json={})
    return getattr(client, method)(path)


@pytest.mark.parametrize(("method", "path"), ADMIN_ONLY + STAFF)
def test_no_session_is_unauthenticated(client, method, path):
    response = _call(client, method, path)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHENTICATED"


@pytest.mark.parametrize(("method", "path"), ADMIN_ONLY + STAFF)
def test_guest_needs_an_account(guest_client, method, path):
    response = _call(guest_client, method, path)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "ACCOUNT_REQUIRED"


@pytest.mark.parametrize("role", [UserRole.USER, UserRole.PARTNER])
@pytest.mark.parametrize(("method", "path"), ADMIN_ONLY + STAFF)
def test_users_and_partners_are_forbidden(db, login_as, role, method, path):
    response = _call(login_as(make_user(db, role=role)), method, path)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


@pytest.mark.parametrize(("method", "path"), ADMIN_ONLY)
def test_moderator_cannot_use_admin_only_endpoints(moderator_client, method, path):
    response = _call(moderator_client, method, path)
    assert response.status_code == 403


def test_locked_admin_is_rejected(db, login_as):
    locked = make_user(db, role=UserRole.ADMIN, is_locked=True)
    assert login_as(locked).get("/api/admin/dashboard").status_code == 401


def test_moderator_can_list_reviews_and_enums(moderator_client):
    assert moderator_client.get("/api/admin/reviews").status_code == 200
    response = moderator_client.get("/api/admin/enums")
    assert response.status_code == 200
    assert response.json()["data"] == {
        "roles": ["USER", "PARTNER", "MODERATOR", "ADMIN"],
        "reviewStatuses": ["PUBLISHED", "HIDDEN", "FLAGGED"],
        "restaurantTypes": ["STREET_FOOD", "LOCAL_EATERY", "RESTAURANT", "CAFE", "MARKET_STALL", "DESSERT_SHOP"],
        "priceRanges": ["BUDGET", "MODERATE", "PREMIUM"],
    }


# ---------------------------------------------------------------- dashboard & areas


def test_dashboard_stats_and_recent_items(db, admin_client, admin):
    def stats():
        return admin_client.get("/api/admin/dashboard").json()["data"]["stats"]

    before = stats()
    area = make_area(db)
    restaurant = make_restaurant(db, area, is_active=False)
    make_user(db, is_locked=True)
    make_review(db, admin, restaurant, status=ReviewStatus.HIDDEN, comment="Ẩn đi nhé")
    make_tour(db, admin, area, [restaurant])

    response = admin_client.get("/api/admin/dashboard")
    assert response.status_code == 200
    data = response.json()["data"]
    after = data["stats"]
    for key in ("users", "lockedUsers", "restaurants", "inactiveRestaurants", "reviews", "hiddenReviews", "tours"):
        assert after[key] == before[key] + 1, key
    assert after["flaggedReviews"] == before["flaggedReviews"]

    review = data["recentReviews"][0]
    assert review["comment"] == "Ẩn đi nhé" and review["status"] == "HIDDEN"
    assert review["user"] == {"fullName": admin.full_name, "email": admin.email}
    assert review["restaurant"] == {"name": restaurant.name, "area": {"nameVi": area.name_vi, "nameEn": area.name_en}}
    tour = data["recentTours"][0]
    assert set(tour) == {"id", "title", "totalCost", "createdAt", "user", "area"}
    assert tour["area"] == {"nameVi": area.name_vi, "nameEn": area.name_en}
    assert tour["createdAt"].endswith("Z")


def test_area_options_include_inactive(db, admin_client):
    active = make_area(db)
    inactive = make_area(db, is_active=False)
    active.sort_order, inactive.sort_order = -100, -99
    db.flush()
    data = admin_client.get("/api/admin/areas").json()["data"]
    ids = [area["id"] for area in data]
    assert ids.index(active.id) < ids.index(inactive.id)
    row = next(area for area in data if area["id"] == inactive.id)
    assert set(row) == {"id", "slug", "nameVi", "nameEn", "latitude", "longitude", "isActive"}
    assert row["isActive"] is False


# ---------------------------------------------------------------- restaurants


def test_slugify_matches_ts():
    assert slugify("Bánh Khoái Thử") == "banh-khoai-thu"
    assert slugify("  --Cà phê!!  ") == "ca-phe"
    assert slugify("x" * 80, max_length=70) == "x" * 70
    assert slugify("Đông Hà") == "dong-ha"  # "đ" used to be dropped (TS bug)
    assert slugify("!!!") == ""


def test_create_restaurant_with_tags_menu_and_image(db, admin_client):
    area = make_area(db)
    payload = create_payload(
        area,
        name="  Bánh Khoái Thử  ",
        imageUrl=PNG_DATA_URL,
        imageAlt="Ảnh bánh",
        tags=[" banh ", "banh", "dac-san"],
        menuItems=[
            {"name": "Bánh khoái", "price": "35000", "isSpicy": True, "allergens": ["egg"]},
            {"name": "Nem lụi", "description": "Thơm", "price": 30000},
        ],
    )
    response = admin_client.post("/api/admin/restaurants", json=payload)
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    assert data["name"] == "Bánh Khoái Thử"
    assert data["slug"].startswith("banh-khoai-thu")
    assert data["images"][0]["url"] == PNG_DATA_URL and data["images"][0]["alt"] == "Ảnh bánh"
    assert [tag["name"] for tag in data["tags"]] == ["banh", "dac-san"]
    assert data["area"] == {"id": area.id, "slug": area.slug, "nameVi": area.name_vi, "nameEn": area.name_en}
    assert data["_count"] == {"reviews": 0, "favorites": 0, "tourStops": 0}
    assert data["averageMealMinutes"] == 45 and data["isActive"] is True
    [category] = data["menuCategories"]
    assert category["name"] == "Signature dishes"
    items = {item["name"]: item for item in category["items"]}
    assert items["Bánh khoái"]["price"] == 35000 and items["Bánh khoái"]["isSpicy"] is True
    assert items["Bánh khoái"]["allergens"] == ["egg"]
    assert items["Bánh khoái"]["description"] == "Admin-created demo menu item."
    assert items["Nem lụi"]["description"] == "Thơm"

    row = db.get(Restaurant, data["id"])
    assert row.is_demo is False
    assert row.cultural_story == "Demo cultural story for presentation."
    assert len(row.opening_hours) == 7
    assert {(hour.open_time, hour.close_time) for hour in row.opening_hours} == {("07:00", "22:00")}


def test_create_restaurant_defaults_tags_and_menu(db, admin_client):
    area = make_area(db)
    payload = create_payload(area, type="CAFE", isSpicy=True, isVegetarianFriendly=True, minPrice=10000, maxPrice=15000)
    data = admin_client.post("/api/admin/restaurants", json=payload).json()["data"]
    assert [tag["name"] for tag in data["tags"]] == sorted(
        ["local-food", "lunch", "dinner", "vegetarian", "spicy", "coffee"]
    )
    assert data["images"] == []
    [item] = data["menuCategories"][0]["items"]
    assert item["name"] == "Bánh Khoái Thử signature dish"
    assert item["description"] == "Món do quản trị viên thêm."
    assert item["price"] == 15000  # max(15_000, round((10000 + 15000) / 2))
    assert item["isVegetarian"] is True and item["isSpicy"] is True


def test_create_restaurant_slug_is_unique(db, admin_client):
    area = make_area(db)
    make_restaurant(db, area, slug="quan-trung-ten")
    first = admin_client.post("/api/admin/restaurants", json=create_payload(area, name="Quán Trùng Tên"))
    second = admin_client.post("/api/admin/restaurants", json=create_payload(area, name="Quán Trùng Tên"))
    assert first.json()["data"]["slug"] == "quan-trung-ten-2"
    assert second.json()["data"]["slug"] == "quan-trung-ten-3"


@pytest.mark.parametrize(
    "image",
    [
        "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
        "data:image/png;base64,@@not-base64@@",
        "javascript:alert(1)",
        "ftp://example.com/a.png",
    ],
)
def test_create_restaurant_rejects_invalid_image(db, admin_client, image):
    response = admin_client.post("/api/admin/restaurants", json=create_payload(make_area(db), imageUrl=image))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_FAILED"
    assert "imageUrl" in response.json()["error"]["fields"]


@pytest.mark.parametrize("image", ["/images/demo/a.jpg", "https://example.com/a.jpg", "http://example.com/a.jpg"])
def test_create_restaurant_accepts_paths_and_urls(db, admin_client, image):
    response = admin_client.post("/api/admin/restaurants", json=create_payload(make_area(db), imageUrl=image))
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["images"][0]["url"] == image
    assert data["images"][0]["alt"] == "Bánh Khoái Thử restaurant image"


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"areaId": "not a cuid"}, "areaId"),
        ({"name": " a "}, "name"),
        ({"latitude": 91}, "latitude"),
        ({"type": "BAR"}, "type"),
        ({"averageMealMinutes": 10}, "averageMealMinutes"),
        ({"menuItems": []}, "menuItems"),
        ({"tags": ["x"] * 13}, "tags"),
    ],
)
def test_create_restaurant_validation(db, admin_client, overrides, field):
    response = admin_client.post("/api/admin/restaurants", json=create_payload(make_area(db), **overrides))
    assert response.status_code == 422
    assert field in response.json()["error"]["fields"]


def test_create_restaurant_price_and_area_errors(db, admin_client):
    area = make_area(db)
    response = admin_client.post("/api/admin/restaurants", json=create_payload(area, minPrice=50000, maxPrice=10000))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "MIN_PRICE_GT_MAX_PRICE"
    missing = admin_client.post("/api/admin/restaurants", json=create_payload(area, areaId="cmissingarea0000000000000"))
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "AREA_NOT_FOUND"


def test_list_restaurants_search_and_pagination(db, admin_client):
    area = make_area(db, name_vi="Vùng Zyxwv")
    for index in range(3):
        make_restaurant(db, area, name=f"Quán {index}")
    other = make_area(db)
    named = make_restaurant(db, other, name="Quán Qwertyuiop")
    make_restaurant(db, other, name="Quán Đã Xóa Qwertyuiop", deleted_at=datetime(2026, 1, 1))

    by_area = admin_client.get("/api/admin/restaurants", params={"q": "zyxwv", "limit": 2}).json()["data"]
    assert by_area["pagination"] == {"page": 1, "limit": 2, "total": 3, "totalPages": 2}
    assert len(by_area["items"]) == 2
    page_two = admin_client.get("/api/admin/restaurants", params={"q": "ZYXWV", "limit": 2, "page": 2}).json()["data"]
    assert len(page_two["items"]) == 1
    assert {item["id"] for item in by_area["items"] + page_two["items"]} == {
        r.id for r in db.scalars(select(Restaurant).where(Restaurant.area_id == area.id))
    }

    by_name = admin_client.get("/api/admin/restaurants", params={"q": "  qwertyUIOP "}).json()["data"]
    assert [item["id"] for item in by_name["items"]] == [named.id]

    assert admin_client.get("/api/admin/restaurants", params={"q": "%"}).json()["data"]["pagination"]["total"] == 0
    assert admin_client.get("/api/admin/restaurants", params={"limit": 51}).status_code == 422
    assert admin_client.get("/api/admin/restaurants", params={"page": 0}).status_code == 422


def test_list_restaurants_counts(db, admin_client, admin):
    area = make_area(db, name_vi="Vùng Đếm Số Abcdq")
    restaurant = make_restaurant(db, area)
    make_review(db, admin, restaurant)
    db.add(Favorite(user_id=admin.id, restaurant_id=restaurant.id))
    make_tour(db, admin, area, [restaurant])
    [item] = admin_client.get("/api/admin/restaurants", params={"q": "abcdq"}).json()["data"]["items"]
    assert item["_count"] == {"reviews": 1, "favorites": 1, "tourStops": 1}
    assert item["tags"] == [{"id": item["tags"][0]["id"], "name": "local-food"}]


def test_update_restaurant(db, admin_client):
    area = make_area(db)
    restaurant = make_restaurant(db, area, tags=["old"])
    response = admin_client.patch(
        f"/api/admin/restaurants/{restaurant.id}",
        json={
            "name": "Tên Mới",
            "description": "",  # empty → unchanged
            "isActive": False,
            "maxPrice": 90000,
            "tags": ["moi", "moi", " hai "],
            "menuItems": [{"name": "Món mới", "price": 45000}],
            "imageAlt": "Alt mới",
        },
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["name"] == "Tên Mới" and data["description"] == "Mô tả"
    assert data["isActive"] is False and data["maxPrice"] == 90000
    assert data["slug"] == restaurant.slug
    assert [tag["name"] for tag in data["tags"]] == ["hai", "moi"]
    assert [item["name"] for item in data["menuCategories"][0]["items"]] == ["Món mới"]
    # alt changed, url kept from the existing first image
    assert [(image["url"], image["alt"]) for image in data["images"]] == [("/images/demo/food/Pho%20Bo.jpg", "Alt mới")]

    replaced = admin_client.patch(f"/api/admin/restaurants/{restaurant.id}", json={"imageUrl": PNG_DATA_URL}).json()
    assert [(image["url"], image["alt"]) for image in replaced["data"]["images"]] == [
        (PNG_DATA_URL, "Restaurant image")
    ]


def test_update_restaurant_errors(db, admin_client):
    restaurant = make_restaurant(db, make_area(db))  # min 20_000, max 50_000
    path = f"/api/admin/restaurants/{restaurant.id}"
    assert admin_client.patch(path, json={}).status_code == 422
    assert admin_client.patch(path, json={"unknown": 1}).status_code == 422
    assert admin_client.patch(path, json={"name": None}).status_code == 422
    price = admin_client.patch(path, json={"minPrice": 60000})
    assert price.status_code == 422 and price.json()["error"]["code"] == "MIN_PRICE_GT_MAX_PRICE"
    assert admin_client.patch(path, json={"imageUrl": "data:image/svg+xml;base64,PHN2Zz4="}).status_code == 422
    assert admin_client.patch("/api/admin/restaurants/missing", json={"name": "Tên"}).status_code == 404


def test_delete_restaurant_with_dependents(db, admin_client, admin):
    area = make_area(db)
    restaurant = make_restaurant(db, area)
    other = make_restaurant(db, area)
    review = make_review(db, admin, restaurant)
    db.add(ModerationAction(moderator_id=admin.id, review_id=review.id, action="HIDE_REVIEW", reason="spam"))
    db.add(Favorite(user_id=admin.id, restaurant_id=restaurant.id))
    tour = make_tour(db, admin, area, [other, restaurant])
    untouched = make_tour(db, admin, area, [other])
    restaurant_id, tour_id, untouched_id = restaurant.id, tour.id, untouched.id
    db.flush()

    response = admin_client.delete(f"/api/admin/restaurants/{restaurant_id}")
    assert response.status_code == 200, response.text
    assert response.json()["data"] == {
        "deleted": True,
        "id": restaurant_id,
        "name": restaurant.name,
        "deletedFoodTours": 1,
    }

    def count(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where))

    assert count(Restaurant, Restaurant.id == restaurant_id) == 0
    assert count(Review, Review.restaurant_id == restaurant_id) == 0
    assert count(Favorite, Favorite.restaurant_id == restaurant_id) == 0
    assert count(RestaurantImage, RestaurantImage.restaurant_id == restaurant_id) == 0
    assert count(MenuCategory, MenuCategory.restaurant_id == restaurant_id) == 0
    assert count(FoodTour, FoodTour.id == tour_id) == 0
    assert count(FoodTour, FoodTour.id == untouched_id) == 1
    assert count(Restaurant, Restaurant.id == other.id) == 1

    assert admin_client.delete(f"/api/admin/restaurants/{restaurant_id}").status_code == 404


# ---------------------------------------------------------------- users


def test_list_users_includes_guests_and_search(db, admin_client):
    tag = "Mnbvcx"
    make_user(db, full_name=f"Người {tag} 1")
    make_user(db, full_name="Khác", email=f"{tag.lower()}@example.com", role=UserRole.MODERATOR)
    guest = User(id=f"guest_{tag}", full_name=f"Khách {tag}", is_guest=True, role=UserRole.USER)
    db.add(guest)
    make_user(db, full_name=f"Đã xóa {tag}", deleted_at=datetime(2026, 1, 1))
    db.flush()

    data = admin_client.get("/api/admin/users", params={"q": tag.upper()}).json()["data"]
    assert data["pagination"]["total"] == 3
    roles = [item["role"] for item in data["items"]]
    assert roles.index("USER") < roles.index("MODERATOR")  # Postgres enum order: USER, MODERATOR, ADMIN, PARTNER
    guest_row = next(item for item in data["items"] if item["id"] == guest.id)
    assert guest_row["isGuest"] is True and guest_row["email"] is None
    assert set(guest_row) == {"id", "email", "fullName", "role", "isLocked", "isGuest", "createdAt", "_count"}
    assert guest_row["_count"] == {"reviews": 0, "favorites": 0, "foodTours": 0}

    paged = admin_client.get("/api/admin/users", params={"q": tag, "limit": 2, "page": 2}).json()["data"]
    assert len(paged["items"]) == 1 and paged["pagination"]["totalPages"] == 2


def test_update_user_role_and_lock(db, admin_client):
    user = make_user(db)
    response = admin_client.patch(f"/api/admin/users/{user.id}", json={"role": "MODERATOR", "isLocked": True})
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["role"] == "MODERATOR" and data["isLocked"] is True and data["isGuest"] is False
    db.refresh(user)
    assert user.role == UserRole.MODERATOR and user.is_locked is True


def test_update_user_guards(db, admin_client, admin):
    path = f"/api/admin/users/{admin.id}"
    demote = admin_client.patch(path, json={"role": "USER"})
    assert demote.status_code == 400 and demote.json()["error"]["code"] == "CANNOT_DEMOTE_SELF"
    lock = admin_client.patch(path, json={"isLocked": True})
    assert lock.status_code == 400 and lock.json()["error"]["code"] == "CANNOT_LOCK_SELF"
    assert admin_client.patch(path, json={"role": "ADMIN", "isLocked": False}).status_code == 200
    db.refresh(admin)
    assert admin.role == UserRole.ADMIN and admin.is_locked is False

    assert admin_client.patch(path, json={}).status_code == 422
    assert admin_client.patch(path, json={"role": "ROOT"}).status_code == 422
    assert admin_client.patch("/api/admin/users/missing", json={"isLocked": True}).status_code == 404


# ---------------------------------------------------------------- reviews


def test_list_reviews_filter_search_and_shape(db, moderator_client):
    area = make_area(db)
    restaurant = make_restaurant(db, area, name="Quán Lkjhgf")
    author = make_user(db, full_name="Tác giả Poiuyt")
    other_author = make_user(db)
    hidden = make_review(db, author, restaurant, status=ReviewStatus.HIDDEN)
    published = make_review(db, other_author, restaurant, comment="Bình luận Poiuyt")
    make_review(db, make_user(db), make_restaurant(db, area), comment="Không khớp")
    deleted = make_review(db, make_user(db), restaurant)
    deleted.deleted_at = datetime(2026, 1, 1)
    db.flush()

    data = moderator_client.get("/api/admin/reviews", params={"q": "poiuyt"}).json()["data"]
    # status asc (PENDING, PUBLISHED, HIDDEN, FLAGGED), then newest first
    assert [item["id"] for item in data["items"]] == [published.id, hidden.id]
    by_restaurant = moderator_client.get("/api/admin/reviews", params={"q": "LKJHGF"}).json()["data"]
    assert by_restaurant["pagination"]["total"] == 2
    filtered = moderator_client.get("/api/admin/reviews", params={"q": "lkjhgf", "status": "HIDDEN"}).json()["data"]
    [item] = filtered["items"]
    assert item["id"] == hidden.id
    assert item["user"] == {"id": author.id, "fullName": author.full_name, "email": author.email}
    assert item["restaurantId"] == restaurant.id
    assert item["restaurant"] == {
        "id": restaurant.id,
        "name": restaurant.name,
        "slug": restaurant.slug,
        "area": {"nameVi": area.name_vi, "nameEn": area.name_en},
    }
    assert moderator_client.get("/api/admin/reviews", params={"status": "NOPE"}).status_code == 422


def test_moderate_review_records_action_and_recalculates_rating(db, login_as):
    moderator = make_user(db, role=UserRole.MODERATOR)
    client = login_as(moderator)
    restaurant = make_restaurant(db, make_area(db), rating_average=0, rating_count=0)
    first = make_review(db, make_user(db), restaurant, rating=5)
    make_review(db, make_user(db), restaurant, rating=4)
    make_review(db, make_user(db), restaurant, rating=4)
    make_review(db, make_user(db), restaurant, rating=1, status=ReviewStatus.HIDDEN)

    response = client.patch(f"/api/admin/reviews/{first.id}", json={"status": "HIDDEN", "reason": "  Spam  "})
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["status"] == "HIDDEN" and data["moderationReason"] == "Spam"
    db.refresh(restaurant)
    assert restaurant.rating_average == 4.0 and restaurant.rating_count == 2

    [action] = db.scalars(select(ModerationAction).where(ModerationAction.review_id == first.id)).all()
    assert action.moderator_id == moderator.id and action.action.value == "HIDE_REVIEW" and action.reason == "Spam"

    client.patch(f"/api/admin/reviews/{first.id}", json={"status": "PUBLISHED", "reason": "Ổn rồi"})
    db.refresh(restaurant)
    assert restaurant.rating_average == 4.33 and restaurant.rating_count == 3
    client.patch(f"/api/admin/reviews/{first.id}", json={"status": "FLAGGED", "reason": "Xem lại"})
    actions = db.scalars(
        select(ModerationAction.action)
        .where(ModerationAction.review_id == first.id)
        .order_by(ModerationAction.created_at)
    ).all()
    assert sorted(action.value for action in actions) == ["FLAG_REVIEW", "HIDE_REVIEW", "PUBLISH_REVIEW"]


def test_moderate_review_validation(db, admin_client):
    review = make_review(db, make_user(db), make_restaurant(db, make_area(db)))
    path = f"/api/admin/reviews/{review.id}"
    assert admin_client.patch(path, json={"status": "PENDING", "reason": "Lý do"}).status_code == 422
    assert admin_client.patch(path, json={"status": "HIDDEN", "reason": "  ab "}).status_code == 422
    assert (
        admin_client.patch("/api/admin/reviews/missing", json={"status": "HIDDEN", "reason": "Lý do"}).status_code
        == 404
    )


def test_admin_writes_invalidate_catalog_cache(db, admin_client):
    from app.core.cache import CATALOG_CACHE, cached

    cached(CATALOG_CACHE, 300, lambda: "stale")
    restaurant = make_restaurant(db, make_area(db))
    admin_client.patch(f"/api/admin/restaurants/{restaurant.id}", json={"isActive": False})
    assert cached(CATALOG_CACHE, 300, lambda: "fresh") == "fresh"
