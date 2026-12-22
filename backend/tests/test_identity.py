"""Identity: port of src/modules/identity/account-service.test.ts (@ 33cca9a) + /auth API and guest transitions."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.errors import AppError
from app.core.security import (
    AUTH_COOKIE_NAME,
    LOCALE_COOKIE_NAME,
    Session,
    new_guest_session,
    verify_password,
    verify_session_token,
)
from app.models import FoodTour, Locale, Review, ReviewStatus, TransportMode, User, UserPreference
from app.models.entities import utcnow
from app.modules.identity.schemas import LoginInput, RegisterInput
from app.modules.identity.service import (
    authenticate_with_password,
    find_guest_row,
    login,
    merge_guest_into_account,
    register,
)
from tests.conftest import session_cookie
from tests.factories import make_area, make_restaurant, make_user


def make_guest(db, **overrides) -> User:
    session = new_guest_session()
    user = User(
        id=session.user_id,
        full_name="Khách",
        is_guest=True,
        preference=UserPreference(cuisines=[], allergies=[]),
        **overrides,
    )
    db.add(user)
    db.flush()
    return user


def guest_session_for(user: User) -> Session:
    return Session(user_id=user.id, email=None, role="USER", is_guest=True)


def make_tour(db, user: User) -> FoodTour:
    tour = FoodTour(
        user_id=user.id,
        title="Chuyến đi",
        start_address="Đông Hà",
        start_latitude=16.8,
        start_longitude=107.1,
        start_at=utcnow(),
        duration_hours=4,
        number_of_days=1,
        number_of_people=2,
        budget=500_000,
        transport_mode=TransportMode.MOTORBIKE,
        preferences={},
        total_cost=0,
        total_distance_km=0,
        total_travel_minutes=0,
    )
    db.add(tour)
    db.flush()
    return tour


def add_review(db, user: User, restaurant, rating: int, **overrides) -> Review:
    review = Review(user_id=user.id, restaurant_id=restaurant.id, rating=rating, comment="Ngon lắm", **overrides)
    db.add(review)
    db.flush()
    return review


def login_input(email: str, password: str) -> LoginInput:
    return LoginInput(email=email, password=password)


# --- authenticateWithPassword (account-service.test.ts) ---------------------------------------------------------


def test_signs_in_with_the_right_password(db):
    user = make_user(db, email="an@example.com", preferred_locale=Locale.en)
    signed_in = authenticate_with_password(db, login_input("an@example.com", "secret123"))
    assert signed_in.id == user.id and signed_in.preferred_locale == Locale.en


def test_rejects_a_wrong_password(db):
    make_user(db, email="an2@example.com")
    with pytest.raises(AppError) as error:
        authenticate_with_password(db, login_input("an2@example.com", "nope"))
    assert (error.value.code, error.value.status) == ("INVALID_CREDENTIALS", 401)


def test_unknown_and_deleted_accounts_look_the_same(db):
    make_user(db, email="gone@example.com", deleted_at=utcnow())
    codes = []
    for email in ("nobody@example.com", "gone@example.com"):
        with pytest.raises(AppError) as error:
            authenticate_with_password(db, login_input(email, "secret123"))
        codes.append((error.value.code, error.value.status))
    assert codes == [("INVALID_CREDENTIALS", 401)] * 2


def test_locked_accounts_are_reported_before_the_password(db, monkeypatch):
    make_user(db, email="locked@example.com", is_locked=True)
    calls = []
    monkeypatch.setattr("app.modules.identity.service.verify_password", lambda *args: calls.append(args) or False)
    with pytest.raises(AppError) as error:
        authenticate_with_password(db, login_input("locked@example.com", "nope"))
    assert (error.value.code, error.value.status) == ("USER_LOCKED", 403)
    assert calls == []


def test_oauth_only_accounts_answer_like_a_wrong_password(db):
    user = make_user(db, email="oauth@example.com")
    user.password_hash = None
    db.flush()
    with pytest.raises(AppError) as error:
        authenticate_with_password(db, login_input("oauth@example.com", "secret123"))
    assert error.value.code == "INVALID_CREDENTIALS"


def test_guest_rows_can_never_sign_in(db):
    make_guest(db, email="ghost@example.com", password_hash=make_user(db).password_hash)
    with pytest.raises(AppError) as error:
        authenticate_with_password(db, login_input("ghost@example.com", "secret123"))
    assert error.value.code == "INVALID_CREDENTIALS"


# --- registerPasswordUser -----------------------------------------------------------------------------------------


def register_input(email: str, full_name: str = "Bình", password: str = "secret123") -> RegisterInput:
    return RegisterInput(email=email, full_name=full_name, password=password)


def test_register_refuses_a_taken_email(db):
    make_user(db, email="taken@example.com")
    with pytest.raises(AppError) as error:
        register(db, register_input("taken@example.com"), None, Locale.vi)
    assert (error.value.code, error.value.status) == ("EMAIL_TAKEN", 409)


def test_register_stores_the_visitor_language(db):
    user = register(db, register_input("c@example.com", "C Lê"), None, Locale.en)
    assert user.preferred_locale == Locale.en


def test_register_creates_a_user_with_hashed_password_and_default_preferences(db):
    user = register(db, register_input("binh@example.com"), None, Locale.vi)
    assert user.role.value == "USER" and not user.is_guest
    assert user.password_hash != "secret123" and verify_password("secret123", user.password_hash)
    assert user.preference is not None
    assert (user.preference.cuisines, user.preference.allergies) == ([], [])
    assert user.preference.spicy_level == 2


def test_register_schema_normalizes_and_limits():
    data = RegisterInput.model_validate({"email": "An@Example.COM", "fullName": "  An Lê  ", "password": "12345678"})
    assert (data.email, data.full_name) == ("an@example.com", "An Lê")
    for bad in (
        {"email": "not-an-email", "fullName": "An", "password": "12345678"},
        {"email": "a@example.com", "fullName": " A ", "password": "12345678"},
        {"email": "a@example.com", "fullName": "An", "password": "short"},
        {"email": "a@example.com", "fullName": "An", "password": "x" * 73},
    ):
        with pytest.raises(ValueError):
            RegisterInput.model_validate(bad)


# --- guest transitions (FR-012, FR-013) ---------------------------------------------------------------------------


def test_register_upgrades_the_guest_row(db):
    restaurant = make_restaurant(db, make_area(db))
    guest = make_guest(db, preferred_locale=Locale.en)
    add_review(db, guest, restaurant, 4)
    upgraded = register(db, register_input("guest@example.com", "Khách Mới"), guest_session_for(guest), Locale.vi)
    assert upgraded.id == guest.id
    assert (upgraded.email, upgraded.full_name, upgraded.is_guest) == ("guest@example.com", "Khách Mới", False)
    assert upgraded.preferred_locale == Locale.en  # the guest's saved language is kept
    assert db.scalar(select(Review).where(Review.user_id == guest.id)) is not None


def test_find_guest_row_ignores_account_sessions(db):
    guest = make_guest(db)
    assert find_guest_row(db, guest_session_for(guest)).id == guest.id
    assert find_guest_row(db, Session(user_id=guest.id, email=None, role="USER")) is None
    assert find_guest_row(db, guest_session_for(make_user(db))) is None  # a real account is never a "guest row"
    assert find_guest_row(db, None) is None


def test_merge_moves_data_and_resolves_duplicates(db):
    area = make_area(db)
    shared, guest_only, reviewed_by_both, revived = (make_restaurant(db, area) for _ in range(4))
    account = make_user(db)
    guest = make_guest(db)

    from app.models import Favorite

    old = (utcnow() - timedelta(days=3)).replace(microsecond=0)
    db.add_all(
        [
            Favorite(user_id=account.id, restaurant_id=shared.id),
            Favorite(user_id=guest.id, restaurant_id=shared.id),
            Favorite(user_id=guest.id, restaurant_id=guest_only.id, created_at=old),
        ]
    )
    db.flush()
    tour = make_tour(db, guest)
    account_review = add_review(db, account, reviewed_by_both, 5)
    dropped = add_review(db, guest, reviewed_by_both, 1)
    add_review(db, account, revived, 2, deleted_at=utcnow())
    moved = add_review(db, guest, revived, 3)
    moved_id, dropped_id, guest_id = moved.id, dropped.id, guest.id

    merge_guest_into_account(db, guest.id, account.id)
    db.commit()
    db.expire_all()

    favorites = {
        f.restaurant_id: f.created_at for f in db.scalars(select(Favorite).where(Favorite.user_id == account.id))
    }
    assert set(favorites) == {shared.id, guest_only.id}
    assert favorites[guest_only.id] == old
    assert db.get(FoodTour, tour.id).user_id == account.id
    assert db.get(Review, account_review.id).user_id == account.id
    assert db.get(Review, dropped_id) is None
    assert db.get(Review, moved_id).user_id == account.id
    assert db.get(User, guest_id) is None
    # the dropped guest review no longer counts in the restaurant's rating
    assert (db.get(type(reviewed_by_both), reviewed_by_both.id).rating_count) == 1


def test_login_without_guest_session_merges_nothing(db):
    account = make_user(db, email="plain@example.com")
    assert login(db, login_input("plain@example.com", "secret123"), None).id == account.id


# --- API ---------------------------------------------------------------------------------------------------------


def test_me_for_a_new_guest_is_virtual_and_creates_no_row(guest_client, db):
    response = guest_client.get("/api/auth/me")
    assert response.status_code == 200
    user = response.json()["data"]["user"]
    assert user["isGuest"] is True and user["fullName"] == "Khách" and user["email"] is None
    assert user["id"].startswith("guest_")
    assert db.get(User, user["id"]) is None


def test_me_requires_a_session(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHENTICATED"


def test_me_for_an_account(db, login_as):
    user = make_user(db)
    data = login_as(user).get("/api/auth/me").json()["data"]["user"]
    assert data == {
        "id": user.id,
        "email": user.email,
        "fullName": user.full_name,
        "avatarUrl": None,
        "role": "USER",
        "preferredLocale": "vi",
        "isGuest": False,
    }


def test_login_sets_cookies(client, db):
    user = make_user(db, email="login@example.com", preferred_locale=Locale.en)
    response = client.post("/api/auth/login", json={"email": " LOGIN@example.com", "password": "secret123"})
    # zod rejects leading whitespace in .email() before trimming; so do we
    assert response.status_code == 422
    response = client.post("/api/auth/login", json={"email": "Login@Example.com", "password": "secret123"})
    assert response.status_code == 200
    assert response.json()["data"]["user"]["id"] == user.id
    assert "passwordHash" not in response.json()["data"]["user"]
    session = verify_session_token(response.cookies[AUTH_COOKIE_NAME])
    assert session == Session(user_id=user.id, email="login@example.com", role="USER", is_guest=False)
    assert response.cookies[LOCALE_COOKIE_NAME] == "en"
    set_cookie = response.headers.get_list("set-cookie")
    session_header = next(header for header in set_cookie if header.startswith(AUTH_COOKIE_NAME))
    assert "Max-Age=604800" in session_header and "HttpOnly" in session_header


def test_login_errors(client, db):
    make_user(db, email="wrong@example.com")
    make_user(db, email="locked-api@example.com", is_locked=True)
    wrong = client.post("/api/auth/login", json={"email": "wrong@example.com", "password": "nope"})
    assert (wrong.status_code, wrong.json()["error"]["code"]) == (401, "INVALID_CREDENTIALS")
    locked = client.post("/api/auth/login", json={"email": "locked-api@example.com", "password": "nope"})
    assert (locked.status_code, locked.json()["error"]["code"]) == (403, "USER_LOCKED")
    invalid = client.post("/api/auth/login", json={"email": "x", "password": ""})
    assert (invalid.status_code, invalid.json()["error"]["code"]) == (422, "VALIDATION_FAILED")
    assert AUTH_COOKIE_NAME not in wrong.cookies


def test_register_creates_an_account(client, db):
    client.cookies.set(LOCALE_COOKIE_NAME, "en")
    response = client.post(
        "/api/auth/register", json={"email": "New@Example.com", "fullName": " Người Mới ", "password": "secret123"}
    )
    assert response.status_code == 201
    user = response.json()["data"]["user"]
    assert (user["email"], user["fullName"], user["isGuest"], user["preferredLocale"]) == (
        "new@example.com",
        "Người Mới",
        False,
        "en",
    )
    assert verify_session_token(response.cookies[AUTH_COOKIE_NAME]).user_id == user["id"]
    taken = client.post(
        "/api/auth/register", json={"email": "new@example.com", "fullName": "Khác", "password": "secret123"}
    )
    assert (taken.status_code, taken.json()["error"]["code"]) == (409, "EMAIL_TAKEN")


def test_guest_first_write_then_register_keeps_data(guest_client, db):
    restaurant = make_restaurant(db, make_area(db))
    guest_id = guest_client.get("/api/auth/me").json()["data"]["user"]["id"]
    assert guest_client.post("/api/favorites", json={"restaurantId": restaurant.id}).status_code == 201
    row = db.get(User, guest_id)
    assert row is not None and row.is_guest and row.full_name == "Khách"

    response = guest_client.post(
        "/api/auth/register", json={"email": "upgrade@example.com", "fullName": "Lan", "password": "secret123"}
    )
    assert response.status_code == 201
    user = response.json()["data"]["user"]
    assert user["id"] == guest_id and user["isGuest"] is False
    session = verify_session_token(response.cookies[AUTH_COOKIE_NAME])
    assert session.user_id == guest_id and not session.is_guest
    guest_client.cookies.set(AUTH_COOKIE_NAME, response.cookies[AUTH_COOKIE_NAME])
    favorites = guest_client.get("/api/favorites").json()["data"]
    assert [favorite["restaurantId"] for favorite in favorites] == [restaurant.id]


def test_guest_without_row_registers_a_new_account(guest_client, db):
    response = guest_client.post(
        "/api/auth/register", json={"email": "fresh@example.com", "fullName": "Hoa", "password": "secret123"}
    )
    assert response.status_code == 201
    assert not response.json()["data"]["user"]["id"].startswith("guest_")


def test_login_merges_guest_data(app, db):
    from fastapi.testclient import TestClient

    area = make_area(db)
    a, b = make_restaurant(db, area), make_restaurant(db, area)
    account = make_user(db, email="merge@example.com")
    guest = make_guest(db)
    from app.models import Favorite

    db.add_all([Favorite(user_id=account.id, restaurant_id=a.id), Favorite(user_id=guest.id, restaurant_id=a.id)])
    db.add(Favorite(user_id=guest.id, restaurant_id=b.id))
    add_review(db, account, a, 5)
    add_review(db, guest, a, 1)
    guest_b_review = add_review(db, guest, b, 4, status=ReviewStatus.PUBLISHED)
    tour = make_tour(db, guest)
    guest_id = guest.id

    client = TestClient(app)
    client.cookies.update(session_cookie(guest_session_for(guest)))
    response = client.post("/api/auth/login", json={"email": "merge@example.com", "password": "secret123"})
    assert response.status_code == 200
    db.expire_all()
    assert db.get(User, guest_id) is None
    assert db.get(FoodTour, tour.id).user_id == account.id
    assert db.get(Review, guest_b_review.id).user_id == account.id
    reviews = db.scalars(select(Review).where(Review.user_id == account.id)).all()
    assert sorted((review.restaurant_id, review.rating) for review in reviews) == sorted([(a.id, 5), (b.id, 4)])
    client.cookies.set(AUTH_COOKIE_NAME, response.cookies[AUTH_COOKIE_NAME])
    favorites = client.get("/api/favorites").json()["data"]
    assert sorted(favorite["restaurantId"] for favorite in favorites) == sorted([a.id, b.id])


def test_failed_login_keeps_the_guest_data(app, db):
    from fastapi.testclient import TestClient

    make_user(db, email="keep@example.com")
    guest = make_guest(db)
    client = TestClient(app)
    client.cookies.update(session_cookie(guest_session_for(guest)))
    response = client.post("/api/auth/login", json={"email": "keep@example.com", "password": "wrong-password"})
    assert response.status_code == 401
    assert db.get(User, guest.id) is not None


def test_logout_clears_the_session_cookie(db, login_as):
    client = login_as(make_user(db))
    response = client.post("/api/auth/logout")
    assert response.status_code == 200 and response.json() == {"ok": True, "data": {"loggedOut": True}}
    header = next(h for h in response.headers.get_list("set-cookie") if h.startswith(AUTH_COOKIE_NAME))
    assert "Max-Age=0" in header or "expires=Thu, 01 Jan 1970" in header
