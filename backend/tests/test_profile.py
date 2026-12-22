"""Profile: port of src/modules/profile/profile-service.test.ts (@ 33cca9a) + PATCH /profile API."""

import pytest
from pydantic import ValidationError

from app.core.errors import AppError
from app.core.security import AUTH_COOKIE_NAME, LOCALE_COOKIE_NAME, verify_password, verify_session_token
from app.models import Locale, User
from app.modules.profile.schemas import UpdateProfileInput
from app.modules.profile.service import update_profile
from tests.factories import make_user


def patch(**fields) -> UpdateProfileInput:
    return UpdateProfileInput.model_validate(fields)


# --- updateProfile (profile-service.test.ts) ----------------------------------------------------------------------


def test_updates_the_name_without_reissuing_the_session(db):
    user = make_user(db, password="oldpass12")
    result = update_profile(db, user.id, patch(fullName="An Lê"))
    assert result.user.full_name == "An Lê" and result.refreshed_session is None


def test_reissues_the_session_when_the_email_changes(db):
    user = make_user(db)
    result = update_profile(db, user.id, patch(email="New-Profile@Example.com"))
    assert result.refreshed_session is not None
    assert (result.refreshed_session.user_id, result.refreshed_session.email) == (user.id, "new-profile@example.com")
    assert result.refreshed_session.role == "USER"


def test_requires_the_correct_current_password(db):
    user = make_user(db, password="oldpass12")
    before = user.password_hash
    with pytest.raises(AppError) as error:
        update_profile(db, user.id, patch(currentPassword="wrong", newPassword="newpass12"))
    assert (error.value.code, error.value.status) == ("WRONG_CURRENT_PASSWORD", 401)
    assert db.get(User, user.id).password_hash == before


def test_hashes_the_new_password(db):
    user = make_user(db, password="oldpass12")
    update_profile(db, user.id, patch(currentPassword="oldpass12", newPassword="newpass12"))
    assert verify_password("newpass12", db.get(User, user.id).password_hash)


def test_password_not_set_for_oauth_only_accounts(db):
    user = make_user(db)
    user.password_hash = None
    db.flush()
    with pytest.raises(AppError) as error:
        update_profile(db, user.id, patch(currentPassword="whatever", newPassword="newpass12"))
    assert (error.value.code, error.value.status) == ("PASSWORD_NOT_SET", 409)


def test_maps_a_unique_violation_to_email_taken(db):
    make_user(db, email="taken-profile@example.com")
    user = make_user(db)
    with pytest.raises(AppError) as error:
        update_profile(db, user.id, patch(email="taken-profile@example.com"))
    assert (error.value.code, error.value.status) == ("EMAIL_TAKEN", 409)


def test_saves_the_preferred_language(db):
    user = make_user(db)
    update_profile(db, user.id, patch(preferredLocale="en"))
    assert db.get(User, user.id).preferred_locale == Locale.en


def test_rejects_a_too_short_full_name_before_touching_the_database(db):
    with pytest.raises(AppError) as error:
        update_profile(db, "no-such-user", patch(fullName="A"))
    assert (error.value.code, error.value.status) == ("INVALID_FULL_NAME", 422)


def test_avatar_null_clears_and_blank_means_no_change(db):
    user = make_user(db, avatar_url="https://example.com/a.png")
    update_profile(db, user.id, patch(avatarUrl="", fullName="Giữ Ảnh"))
    assert db.get(User, user.id).avatar_url == "https://example.com/a.png"
    update_profile(db, user.id, patch(avatarUrl=None))
    assert db.get(User, user.id).avatar_url is None


# --- updateProfileSchema -----------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "fields",
    [
        {},
        {"fullName": "   "},
        {"email": "not-an-email"},
        {"email": None},
        {"avatarUrl": "ftp://example.com/a.png"},
        {"newPassword": "short", "currentPassword": "oldpass12"},
        {"newPassword": "newpass12"},
        {"preferredLocale": "fr"},
        {"fullName": "x" * 101},
    ],
)
def test_schema_rejects(fields):
    with pytest.raises(ValidationError):
        UpdateProfileInput.model_validate(fields)


def test_schema_accepts_data_url_avatars():
    data = patch(avatarUrl="data:image/png;base64,AAAA")
    assert data.avatar_url.startswith("data:image/png")


# --- API ---------------------------------------------------------------------------------------------------------


def test_patch_profile_sets_locale_cookie_and_reissues_session(db, login_as):
    user = make_user(db)
    client = login_as(user)
    response = client.patch("/api/profile", json={"preferredLocale": "en", "email": "renamed@example.com"})
    assert response.status_code == 200
    data = response.json()["data"]["user"]
    assert (data["preferredLocale"], data["email"], data["isGuest"]) == ("en", "renamed@example.com", False)
    assert response.cookies[LOCALE_COOKIE_NAME] == "en"
    assert verify_session_token(response.cookies[AUTH_COOKIE_NAME]).email == "renamed@example.com"


def test_patch_profile_without_email_change_keeps_the_cookie(db, login_as):
    response = login_as(make_user(db)).patch("/api/profile", json={"fullName": "Tên Mới"})
    assert response.status_code == 200
    assert AUTH_COOKIE_NAME not in response.cookies and LOCALE_COOKIE_NAME not in response.cookies


def test_patch_profile_error_codes(db, login_as):
    client = login_as(make_user(db, password="oldpass12"))
    short = client.patch("/api/profile", json={"fullName": "A"})
    assert (short.status_code, short.json()["error"]["code"]) == (422, "INVALID_FULL_NAME")
    wrong = client.patch("/api/profile", json={"currentPassword": "nope", "newPassword": "newpass12"})
    assert (wrong.status_code, wrong.json()["error"]["code"]) == (401, "WRONG_CURRENT_PASSWORD")
    empty = client.patch("/api/profile", json={})
    assert (empty.status_code, empty.json()["error"]["code"]) == (422, "VALIDATION_FAILED")


def test_guest_may_change_name_and_locale(guest_client, db):
    response = guest_client.patch("/api/profile", json={"fullName": "Khách Lan", "preferredLocale": "en"})
    assert response.status_code == 200
    data = response.json()["data"]["user"]
    assert (data["fullName"], data["isGuest"], data["preferredLocale"]) == ("Khách Lan", True, "en")
    assert db.get(User, data["id"]).is_guest  # first write created the guest row


@pytest.mark.parametrize(
    "fields",
    [{"email": "guest@example.com"}, {"currentPassword": "whatever1", "newPassword": "newpass12"}],
)
def test_guest_cannot_change_email_or_password(guest_client, db, fields):
    response = guest_client.patch("/api/profile", json=fields)
    assert (response.status_code, response.json()["error"]["code"]) == (403, "ACCOUNT_REQUIRED")


def test_patch_profile_requires_a_session(client):
    assert client.patch("/api/profile", json={"fullName": "Ai Đó"}).status_code == 401
