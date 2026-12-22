"""Accounts: password sign-in, registration, and the guest → account transitions (spec 008 FR-012, FR-013)."""

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.core.cache import CATALOG_CACHE, invalidate
from app.core.errors import AppError
from app.core.security import Session, hash_password, verify_password
from app.models import Favorite, FoodTour, Locale, Review, User, UserPreference, UserRole
from app.modules.reviews import recalculate_restaurant_rating

from .schemas import LoginInput, RegisterInput


def _invalid_credentials() -> AppError:
    return AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401)


def _email_taken() -> AppError:
    return AppError("EMAIL_TAKEN", "Email is already registered.", 409)


def account_session(user: User) -> Session:
    return Session(user_id=user.id, email=user.email, role=user.role.value, is_guest=False)


def authenticate_with_password(db: DbSession, data: LoginInput) -> User:
    """Port of authenticateWithPassword(). Deleted accounts are indistinguishable from unknown ones."""
    user = db.scalar(select(User).where(User.email == data.email))
    if user is None or user.deleted_at is not None or user.is_guest:
        raise _invalid_credentials()
    if user.is_locked:  # reported before the password is checked
        raise AppError("USER_LOCKED", "This account is locked.", 403)
    # OAuth-only accounts have no password: answer exactly like a wrong password.
    if not user.password_hash or not verify_password(data.password, user.password_hash):
        raise _invalid_credentials()
    return user


def find_guest_row(db: DbSession, session: Session | None) -> User | None:
    """The caller's guest row, if the caller holds a guest session whose row exists (and is still a guest)."""
    if session is None or not session.is_guest:
        return None
    return db.scalar(select(User).where(User.id == session.user_id, User.is_guest.is_(True), User.deleted_at.is_(None)))


def merge_guest_into_account(db: DbSession, guest_id: str, account_id: str) -> None:
    """Move a guest's data to an account, then delete the guest row (FR-013). Flushes; the caller commits.

    - favorites: copied (keeping createdAt), duplicates skipped;
    - food tours: reassigned;
    - reviews: moved unless the account already has a live review of that restaurant, in which case the guest's
      review is dropped (and that restaurant's rating recalculated). A soft-deleted account review gives way.
    """
    if guest_id == account_id:
        return

    guest_favorites = db.execute(
        select(Favorite.restaurant_id, Favorite.created_at).where(Favorite.user_id == guest_id)
    ).all()
    if guest_favorites:
        db.execute(
            insert(Favorite)
            .values(
                [
                    {"user_id": account_id, "restaurant_id": restaurant_id, "created_at": created_at}
                    for restaurant_id, created_at in guest_favorites
                ]
            )
            .on_conflict_do_nothing()
        )

    db.execute(
        update(FoodTour).where(FoodTour.user_id == guest_id).values(user_id=account_id),
        execution_options={"synchronize_session": False},
    )

    dropped_for: set[str] = set()
    guest_reviews = db.scalars(select(Review).where(Review.user_id == guest_id, Review.deleted_at.is_(None))).all()
    for review in guest_reviews:
        own = db.scalar(
            select(Review).where(Review.user_id == account_id, Review.restaurant_id == review.restaurant_id)
        )
        if own is not None and own.deleted_at is None:
            db.delete(review)
            dropped_for.add(review.restaurant_id)
            continue
        if own is not None:
            db.delete(own)
            db.flush()
        review.user_id = account_id
    db.flush()

    # Remaining guest rows (favorites, soft-deleted reviews, preference) go with the guest via ON DELETE CASCADE.
    db.execute(delete(User).where(User.id == guest_id, User.is_guest.is_(True)))
    for restaurant_id in dropped_for:
        recalculate_restaurant_rating(db, restaurant_id)


def login(db: DbSession, data: LoginInput, session: Session | None) -> User:
    """Sign in; a guest caller's data is merged into the account in the same transaction."""
    user = authenticate_with_password(db, data)
    guest = find_guest_row(db, session)
    if guest is not None:
        try:
            merge_guest_into_account(db, guest.id, user.id)
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.expire_all()
        invalidate(CATALOG_CACHE)
    return user


def register(db: DbSession, data: RegisterInput, session: Session | None, locale: Locale) -> User:
    """Port of registerPasswordUser(); a guest caller's row is upgraded in place (FR-012): same id, data kept."""
    if db.scalar(select(User.id).where(User.email == data.email)) is not None:
        raise _email_taken()

    password_hash = hash_password(data.password)
    guest = find_guest_row(db, session)
    if guest is not None and not guest.is_locked:
        guest.email = data.email
        guest.password_hash = password_hash
        guest.full_name = data.full_name
        guest.is_guest = False
        user = guest
    else:
        user = User(
            email=data.email,
            full_name=data.full_name,
            password_hash=password_hash,
            role=UserRole.USER,
            preferred_locale=locale,
            preference=UserPreference(cuisines=[], allergies=[]),
        )
        db.add(user)
    try:
        db.commit()
    except IntegrityError as error:  # concurrent registration with the same email
        db.rollback()
        raise _email_taken() from error
    return user
