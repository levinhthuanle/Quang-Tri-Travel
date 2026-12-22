from app.core.security import (
    Session,
    create_session_token,
    has_any_role,
    hash_password,
    new_guest_session,
    verify_password,
    verify_session_token,
)
from tests.factories import make_user


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["database"] == "reachable"


def test_bcryptjs_hashes_still_verify():
    # Hash produced by bcryptjs 3 (the previous TypeScript backend) for "VeQuangTri@123" (spec 008 FR-007).
    legacy = "$2b$10$fHaNIBHeiKLZsHbXCvRue.R/ovMOiBwBHMtGTSkEHYrNwpT9ovLI2"
    assert verify_password("VeQuangTri@123", legacy)
    assert not verify_password("wrong-password", legacy)
    fresh = hash_password("secret123")
    assert verify_password("secret123", fresh)
    assert not verify_password("nope", fresh)
    assert not verify_password("x", None)


def test_session_round_trip_and_tamper():
    guest = new_guest_session()
    assert guest.user_id.startswith("guest_") and guest.is_guest and guest.role == "USER"
    assert verify_session_token(create_session_token(guest)) == guest
    account = Session(user_id="u1", email="a@example.com", role="ADMIN")
    assert verify_session_token(create_session_token(account)) == account
    assert verify_session_token(create_session_token(guest) + "x") is None
    assert verify_session_token(None) is None


def test_partner_keeps_user_rights():
    assert has_any_role("PARTNER", ("USER",))
    assert not has_any_role("USER", ("PARTNER",))
    assert not has_any_role("PARTNER", ("ADMIN", "MODERATOR"))


def test_factories_and_rollback(db):
    user = make_user(db)
    assert user.id and user.email.endswith("@example.com")
