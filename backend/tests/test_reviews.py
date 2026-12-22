"""Reviews: create/update/delete own reviews (src/modules/reviews/review-service.ts @ 33cca9a) + API."""

import pytest
from pydantic import ValidationError

from app.core import cache
from app.models import Restaurant, Review, ReviewStatus, User
from app.models.entities import utcnow
from app.modules.reviews.schemas import ReviewInput
from app.modules.reviews.service import recalculate_restaurant_rating, to_fixed_2
from tests.factories import make_area, make_restaurant, make_user


def add_review(db, user, restaurant, rating, **overrides) -> Review:
    review = Review(user_id=user.id, restaurant_id=restaurant.id, rating=rating, comment="Ngon", **overrides)
    db.add(review)
    db.flush()
    return review


def fresh(db, model, row_id):
    db.expire_all()
    return db.get(model, row_id)


def test_review_input_schema():
    assert ReviewInput.model_validate({"rating": 5, "comment": "  Rất ngon  "}).comment == "Rất ngon"
    for bad in (
        {"rating": 0, "comment": "Ngon"},
        {"rating": 6, "comment": "Ngon"},
        {"rating": 4.5, "comment": "Ngon"},
        {"rating": "5", "comment": "Ngon"},
        {"rating": 3, "comment": " a "},
        {"rating": 3, "comment": "x" * 801},
    ):
        with pytest.raises(ValidationError):
            ReviewInput.model_validate(bad)


def test_to_fixed_matches_javascript():
    assert to_fixed_2(4.125) == 4.13  # Python's round() would give 4.12
    assert to_fixed_2(2.025) == 2.02  # binary 2.0249999…, as in JS
    assert to_fixed_2(10 / 3) == 3.33


def test_recalculate_counts_only_published_live_reviews(db):
    restaurant = make_restaurant(db, make_area(db), rating_average=0, rating_count=0)
    add_review(db, make_user(db), restaurant, 5)
    add_review(db, make_user(db), restaurant, 4)
    add_review(db, make_user(db), restaurant, 4)
    add_review(db, make_user(db), restaurant, 1, status=ReviewStatus.HIDDEN)
    add_review(db, make_user(db), restaurant, 1, deleted_at=utcnow())
    recalculate_restaurant_rating(db, restaurant.id)
    assert (restaurant.rating_average, restaurant.rating_count) == (4.33, 3)


def test_post_review_creates_and_updates_the_aggregate(db, login_as):
    restaurant = make_restaurant(db, make_area(db), rating_average=0, rating_count=0)
    add_review(db, make_user(db), restaurant, 2)
    client = login_as(make_user(db))
    response = client.post(f"/api/restaurants/{restaurant.slug}/reviews", json={"rating": 5, "comment": "Tuyệt vời"})
    assert response.status_code == 201
    review = response.json()["data"]
    assert set(review) == {
        "id", "userId", "restaurantId", "rating", "comment", "status", "moderationReason",
        "createdAt", "updatedAt", "deletedAt",
    }  # fmt: skip
    assert (review["status"], review["rating"], review["restaurantId"]) == ("PUBLISHED", 5, restaurant.id)
    stored = fresh(db, Restaurant, restaurant.id)
    assert (stored.rating_average, stored.rating_count) == (3.5, 2)

    # a second post edits the same review
    again = client.post(f"/api/restaurants/{restaurant.id}/reviews", json={"rating": 4, "comment": "Vẫn ngon"})
    assert again.status_code == 201 and again.json()["data"]["id"] == review["id"]
    assert fresh(db, Restaurant, restaurant.id).rating_average == 3.0


def test_post_review_on_a_hidden_review_goes_back_to_moderation(db, login_as):
    restaurant = make_restaurant(db, make_area(db))
    user = make_user(db)
    hidden = add_review(db, user, restaurant, 1, status=ReviewStatus.HIDDEN, deleted_at=utcnow())
    response = login_as(user).post(f"/api/restaurants/{restaurant.id}/reviews", json={"rating": 3, "comment": "Sửa"})
    data = response.json()["data"]
    assert data["id"] == hidden.id
    assert (data["status"], data["moderationReason"], data["deletedAt"]) == (
        "PENDING",
        "Edited by user; pending review.",
        None,
    )


def test_post_review_unknown_or_inactive_restaurant(db, login_as):
    client = login_as(make_user(db))
    inactive = make_restaurant(db, make_area(db), is_active=False)
    for target in ("missing", inactive.id):
        response = client.post(f"/api/restaurants/{target}/reviews", json={"rating": 3, "comment": "Ngon"})
        assert (response.status_code, response.json()["error"]["code"]) == (404, "NOT_FOUND")
    invalid = client.post(f"/api/restaurants/{inactive.id}/reviews", json={"rating": 9, "comment": "Ngon"})
    assert invalid.status_code == 422


def test_guest_can_review(guest_client, db):
    restaurant = make_restaurant(db, make_area(db))
    response = guest_client.post(f"/api/restaurants/{restaurant.id}/reviews", json={"rating": 4, "comment": "Ngon"})
    assert response.status_code == 201
    assert db.get(User, response.json()["data"]["userId"]).is_guest


def test_patch_and_delete_own_review_only(db, login_as):
    restaurant = make_restaurant(db, make_area(db), rating_average=0, rating_count=0)
    author, stranger = make_user(db), make_user(db)
    review = add_review(db, author, restaurant, 2)
    add_review(db, make_user(db), restaurant, 4)

    other = login_as(stranger)
    for response in (
        other.patch(f"/api/reviews/{review.id}", json={"rating": 5, "comment": "Hack"}),
        other.delete(f"/api/reviews/{review.id}"),
    ):
        assert (response.status_code, response.json()["error"]["code"]) == (404, "NOT_FOUND")

    client = login_as(author)
    patched = client.patch(f"/api/reviews/{review.id}", json={"rating": 5, "comment": "Đổi ý"})
    assert patched.status_code == 200
    assert (patched.json()["data"]["rating"], patched.json()["data"]["status"]) == (5, "PUBLISHED")
    assert fresh(db, Restaurant, restaurant.id).rating_average == 4.5

    deleted = client.delete(f"/api/reviews/{review.id}")
    assert deleted.status_code == 200 and deleted.json()["data"] == {"deleted": True}
    stored = fresh(db, Restaurant, restaurant.id)
    assert (stored.rating_average, stored.rating_count) == (4.0, 1)
    assert fresh(db, Review, review.id).deleted_at is not None
    assert client.delete(f"/api/reviews/{review.id}").status_code == 404  # already deleted


def test_patch_flagged_review_goes_pending(db, login_as):
    restaurant = make_restaurant(db, make_area(db))
    user = make_user(db)
    review = add_review(db, user, restaurant, 3, status=ReviewStatus.FLAGGED)
    data = login_as(user).patch(f"/api/reviews/{review.id}", json={"rating": 3, "comment": "Sửa lại"}).json()["data"]
    assert (data["status"], data["moderationReason"]) == ("PENDING", "Edited by user; pending review.")


def test_rating_changes_invalidate_the_catalog_cache(db, login_as):
    restaurant = make_restaurant(db, make_area(db))
    cache.cached(cache.CATALOG_CACHE, 300, lambda: "stale")
    login_as(make_user(db)).post(f"/api/restaurants/{restaurant.id}/reviews", json={"rating": 5, "comment": "Ngon"})
    assert cache.cached(cache.CATALOG_CACHE, 300, lambda: "fresh") == "fresh"
    cache.invalidate(cache.CATALOG_CACHE)


def test_reviews_require_a_session(client):
    assert client.post("/api/restaurants/x/reviews", json={"rating": 3, "comment": "Ngon"}).status_code == 401
    assert client.delete("/api/reviews/x").status_code == 401
