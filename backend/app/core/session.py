"""Request-level identity (contracts/api.md, "Session and guest mode").

- current_session  : decoded cookie or None
- current_actor    : session required; a guest without a DB row is a *virtual* user (nothing is created)
- writing_actor    : like current_actor, but creates the guest's row on first write (spec 008 FR-011)
- require_account  : a real (non-guest) account with one of the given roles
"""

from collections.abc import Callable
from dataclasses import dataclass

from fastapi import Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import (
    AUTH_COOKIE_NAME,
    LOCALE_COOKIE_NAME,
    Session,
    create_session_token,
    has_any_role,
    verify_session_token,
)
from app.models import Locale, User, UserPreference, UserRole

GUEST_DISPLAY_NAME = "Khách"


@dataclass(frozen=True)
class Actor:
    """The caller. `exists` is False for a guest that has not saved anything yet (no DB row)."""

    id: str
    email: str | None
    full_name: str
    avatar_url: str | None
    role: str
    preferred_locale: str
    is_guest: bool
    exists: bool

    def safe_user(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "fullName": self.full_name,
            "avatarUrl": self.avatar_url,
            "role": self.role,
            "preferredLocale": self.preferred_locale,
            "isGuest": self.is_guest,
        }


def actor_from_user(user: User) -> Actor:
    return Actor(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        avatar_url=user.avatar_url,
        role=user.role.value,
        preferred_locale=user.preferred_locale.value,
        is_guest=user.is_guest,
        exists=True,
    )


def safe_user(user: User) -> dict:
    return actor_from_user(user).safe_user()


def current_session(request: Request) -> Session | None:
    return verify_session_token(request.cookies.get(AUTH_COOKIE_NAME))


def _load_user(db: DbSession, user_id: str) -> User | None:
    return db.scalar(select(User).where(User.id == user_id, User.deleted_at.is_(None)))


def _request_locale(request: Request) -> Locale:
    return Locale.en if request.cookies.get(LOCALE_COOKIE_NAME) == "en" else Locale.vi


def current_actor(
    request: Request, session: Session | None = Depends(current_session), db: DbSession = Depends(get_db)
) -> Actor:
    if session is None:
        raise AppError("UNAUTHENTICATED", "Authentication required.", 401)
    user = _load_user(db, session.user_id)
    if user is None:
        if session.is_guest:
            return Actor(
                id=session.user_id,
                email=None,
                full_name=GUEST_DISPLAY_NAME,
                avatar_url=None,
                role="USER",
                preferred_locale=_request_locale(request).value,
                is_guest=True,
                exists=False,
            )
        raise AppError("UNAUTHENTICATED", "Authentication required.", 401)
    if user.is_locked:
        raise AppError("UNAUTHENTICATED", "This account is locked.", 401)
    return actor_from_user(user)


def ensure_guest_row(db: DbSession, user_id: str, locale: Locale) -> None:
    """Create the guest's User row (idempotent, safe under concurrent first writes)."""
    if db.get(User, user_id) is not None:
        return
    db.add(
        User(
            id=user_id,
            full_name=GUEST_DISPLAY_NAME,
            role=UserRole.USER,
            preferred_locale=locale,
            is_guest=True,
            preference=UserPreference(cuisines=[], allergies=[]),
        )
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # another request created it first


def writing_actor(
    request: Request, session: Session | None = Depends(current_session), db: DbSession = Depends(get_db)
) -> Actor:
    if session is not None and session.is_guest and _load_user(db, session.user_id) is None:
        ensure_guest_row(db, session.user_id, _request_locale(request))
    return current_actor(request, session, db)


def require_account(*roles: str) -> Callable[..., Actor]:
    allowed = roles or ("USER",)

    def dependency(actor: Actor = Depends(current_actor)) -> Actor:
        if actor.is_guest:
            raise AppError("ACCOUNT_REQUIRED", "Sign in with an account to continue.", 401)
        if not has_any_role(actor.role, allowed):
            raise AppError("FORBIDDEN", "Insufficient permissions.", 403)
        return actor

    return dependency


def set_session_cookie(response: Response, session: Session) -> None:
    response.set_cookie(
        AUTH_COOKIE_NAME,
        create_session_token(session),
        max_age=session.max_age,
        httponly=True,
        samesite="lax",
        secure=get_settings().is_production,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(AUTH_COOKIE_NAME, path="/")


def set_locale_cookie(response: Response, locale: str) -> None:
    response.set_cookie(LOCALE_COOKIE_NAME, locale, max_age=60 * 60 * 24 * 365, samesite="lax", path="/")
