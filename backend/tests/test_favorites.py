"""Favorites: listFavorites/addFavorite/removeFavorite (src/modules/favorites/favorite-service.ts @ 33cca9a) + API."""

from datetime import timedelta

from app.models import Favorite, RestaurantImage, RestaurantTag, User
from app.models.entities import utcnow
from app.modules.favorites import count_favorites, is_favorite, list_favorites
from tests.factories import make_area, make_restaurant, make_user


def test_list_favorites_shape_and_order(db):
    area = make_area(db)
    older, newer = make_restaurant(db, area, tags=["z-tag", "a-tag"]), make_restaurant(db, area)
    older.images.append(RestaurantImage(url="/second.jpg", alt="Hai", sort_order=5))
    older.images.append(RestaurantImage(url="/first.jpg", alt="Một", sort_order=0))
    user = make_user(db)
    db.add_all(
        [
            Favorite(user_id=user.id, restaurant_id=older.id, created_at=utcnow() - timedelta(days=1)),
            Favorite(user_id=user.id, restaurant_id=newer.id),
        ]
    )
    db.flush()

    favorites = list_favorites(db, user.id)
    assert [favorite["restaurantId"] for favorite in favorites] == [newer.id, older.id]
    item = favorites[1]
    assert set(item) == {"userId", "restaurantId", "createdAt", "restaurant"}
    assert item["createdAt"].endswith("Z")
    restaurant = item["restaurant"]
    assert set(restaurant) == {
        "id", "name", "slug", "description", "minPrice", "maxPrice", "ratingAverage", "averageMealMinutes",
        "hasPriceInfo", "area", "images", "tags",
    }  # fmt: skip
    assert set(restaurant["area"]) == {
        "id", "slug", "nameVi", "nameEn", "coverImageUrl", "coverImageAlt", "coverImageCredit",
    }  # fmt: skip
    assert restaurant["images"] == [{"url": "/first.jpg", "alt": "Một"}]
    assert restaurant["tags"] == [{"name": "a-tag"}, {"name": "z-tag"}]
    assert count_favorites(db, user.id) == 2 and is_favorite(db, user.id, older.id)


def test_guest_without_row_gets_an_empty_list_and_no_row(guest_client, db):
    response = guest_client.get("/api/favorites")
    assert response.status_code == 200 and response.json()["data"] == []
    session_user = guest_client.get("/api/auth/me").json()["data"]["user"]["id"]
    assert db.get(User, session_user) is None


def test_first_favorite_creates_the_guest_row(guest_client, db):
    restaurant = make_restaurant(db, make_area(db))
    response = guest_client.post("/api/favorites", json={"restaurantId": restaurant.id})
    assert response.status_code == 201
    data = response.json()["data"]
    guest = db.get(User, data["userId"])
    assert guest is not None and guest.is_guest and guest.full_name == "Khách"
    assert guest.preference is not None
    assert set(data) == {"userId", "restaurantId", "createdAt"} and data["restaurantId"] == restaurant.id
    # idempotent (upsert), and the data survives across requests
    again = guest_client.post("/api/favorites", json={"restaurantId": restaurant.id})
    assert again.status_code == 201 and again.json()["data"]["createdAt"] == data["createdAt"]
    assert [f["restaurantId"] for f in guest_client.get("/api/favorites").json()["data"]] == [restaurant.id]


def test_add_favorite_rejects_unknown_and_inactive(db, login_as):
    client = login_as(make_user(db))
    inactive = make_restaurant(db, make_area(db), is_active=False)
    deleted = make_restaurant(db, make_area(db), deleted_at=utcnow())
    for restaurant_id in ("missing", inactive.id, deleted.id):
        response = client.post("/api/favorites", json={"restaurantId": restaurant_id})
        assert (response.status_code, response.json()["error"]["code"]) == (404, "NOT_FOUND")
    invalid = client.post("/api/favorites", json={"restaurantId": ""})
    assert (invalid.status_code, invalid.json()["error"]["code"]) == (422, "VALIDATION_FAILED")


def test_remove_favorite(db, login_as):
    user = make_user(db)
    restaurant = make_restaurant(db, make_area(db))
    db.add(Favorite(user_id=user.id, restaurant_id=restaurant.id))
    db.flush()
    client = login_as(user)
    response = client.delete(f"/api/favorites/{restaurant.id}")
    assert response.status_code == 200 and response.json()["data"] == {"deleted": True}
    assert not is_favorite(db, user.id, restaurant.id)
    # removing a missing favorite is not an error (TS answered ok)
    assert client.delete("/api/favorites/missing").status_code == 200


def test_favorites_require_a_session(client):
    assert client.get("/api/favorites").status_code == 401
    assert client.post("/api/favorites", json={"restaurantId": "x"}).status_code == 401


def test_locked_account_cannot_use_favorites(db, login_as):
    client = login_as(make_user(db, is_locked=True))
    assert client.get("/api/favorites").status_code == 401


def test_users_only_see_their_own_favorites(db, login_as):
    restaurant = make_restaurant(db, make_area(db))
    other = make_user(db)
    db.add(Favorite(user_id=other.id, restaurant_id=restaurant.id))
    db.add(RestaurantTag(restaurant_id=restaurant.id, name="extra"))
    db.flush()
    assert login_as(make_user(db)).get("/api/favorites").json()["data"] == []
