from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.core.errors import AppError
from app.core.security import Session, hash_password, verify_password
from app.models import Locale, User

from .schemas import UpdateProfileInput


@dataclass(frozen=True)
class ProfileUpdate:
    user: User
    # Present when the session cookie must be re-issued (email changed).
    refreshed_session: Session | None


def update_profile(db: DbSession, user_id: str, data: UpdateProfileInput) -> ProfileUpdate:
    """Port of updateProfile() (src/modules/profile/profile-service.ts @ 33cca9a), plus preferredLocale."""
    if data.full_name is not None and len(data.full_name) < 2:
        raise AppError("INVALID_FULL_NAME", "Full name must be at least 2 characters.", 422)

    user = db.scalar(select(User).where(User.id == user_id))
    if user is None:
        raise AppError("UNAUTHENTICATED", "Authentication required.", 401)
    if user.is_guest and data.changes_credentials:
        raise AppError("ACCOUNT_REQUIRED", "Create an account to set an email or a password.", 403)
    previous_email = user.email

    if data.new_password:
        # Setting a first password for OAuth-only accounts is not supported here.
        if not user.password_hash:
            raise AppError("PASSWORD_NOT_SET", "This account signs in without a password.", 409)
        if not verify_password(data.current_password or "", user.password_hash):
            raise AppError("WRONG_CURRENT_PASSWORD", "Current password is incorrect.", 401)

    if data.full_name is not None:
        user.full_name = data.full_name
    if data.email is not None:
        user.email = data.email
    if data.changes_avatar:
        user.avatar_url = data.avatar_url
    if data.preferred_locale is not None:
        user.preferred_locale = Locale(data.preferred_locale)
    if data.new_password:
        user.password_hash = hash_password(data.new_password)

    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise AppError("EMAIL_TAKEN", "Email is already registered.", 409) from error

    refreshed = None
    if user.email != previous_email:
        refreshed = Session(user_id=user.id, email=user.email, role=user.role.value, is_guest=user.is_guest)
    return ProfileUpdate(user=user, refreshed_session=refreshed)
