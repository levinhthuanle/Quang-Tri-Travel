import time
import uuid
from dataclasses import dataclass
from typing import Literal

import bcrypt
import jwt

from app.core.config import get_settings

AUTH_COOKIE_NAME = "vqt_session"
LOCALE_COOKIE_NAME = "NEXT_LOCALE"
ACCOUNT_SESSION_SECONDS = 60 * 60 * 24 * 7
GUEST_SESSION_SECONDS = 60 * 60 * 24 * 365
ROLES = ("USER", "PARTNER", "MODERATOR", "ADMIN")
Role = Literal["USER", "PARTNER", "MODERATOR", "ADMIN"]


@dataclass(frozen=True)
class Session:
    """Decoded `vqt_session` JWT. Same claims as frontend/src/modules/identity/session-token.ts."""

    user_id: str
    email: str | None
    role: Role
    is_guest: bool = False

    @property
    def max_age(self) -> int:
        return GUEST_SESSION_SECONDS if self.is_guest else ACCOUNT_SESSION_SECONDS


def create_session_token(session: Session) -> str:
    now = int(time.time())
    payload = {
        "userId": session.user_id,
        "email": session.email,
        "role": session.role,
        "isGuest": session.is_guest,
        "iat": now,
        "exp": now + session.max_age,
    }
    return jwt.encode(payload, get_settings().auth_secret, algorithm="HS256")


def verify_session_token(token: str | None) -> Session | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, get_settings().auth_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    user_id, email, role = payload.get("userId"), payload.get("email"), payload.get("role")
    if not isinstance(user_id, str) or not (email is None or isinstance(email, str)) or role not in ROLES:
        return None
    return Session(user_id=user_id, email=email, role=role, is_guest=payload.get("isGuest") is True)


def new_guest_session() -> Session:
    return Session(user_id=f"guest_{uuid.uuid4()}", email=None, role="USER", is_guest=True)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(password: str, password_hash: str | None) -> bool:
    """Accepts hashes made by bcryptjs ($2a$/$2b$) as well as by Python bcrypt."""
    if not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


# Roles a user effectively holds: a PARTNER keeps every USER capability (spec 001 FR-014).
_EFFECTIVE_ROLES: dict[str, tuple[str, ...]] = {
    "USER": ("USER",),
    "PARTNER": ("PARTNER", "USER"),
    "MODERATOR": ("MODERATOR",),
    "ADMIN": ("ADMIN",),
}


def has_any_role(role: str, allowed: tuple[str, ...] | list[str]) -> bool:
    return any(required in _EFFECTIVE_ROLES.get(role, ()) for required in allowed)
