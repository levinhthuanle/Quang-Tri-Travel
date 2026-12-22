from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.cache import CATALOG_CACHE, invalidate
from app.core.errors import AppError
from app.core.serialize import plain
from app.models import Restaurant, Review, ReviewStatus
from app.models.entities import utcnow

from .schemas import ReviewInput

EDITED_PENDING_REASON = "Edited by user; pending review."


def review_to_dict(review: Review) -> dict[str, Any]:
    """A Review row as Prisma returned it (all scalar fields, camelCase)."""
    return plain(
        {
            "id": review.id,
            "userId": review.user_id,
            "restaurantId": review.restaurant_id,
            "rating": review.rating,
            "comment": review.comment,
            "status": review.status,
            "moderationReason": review.moderation_reason,
            "createdAt": review.created_at,
            "updatedAt": review.updated_at,
            "deletedAt": review.deleted_at,
        }
    )


def find_own_review(db: Session, user_id: str, restaurant_id: str) -> dict[str, Any] | None:
    """Port of findOwnReview() (src/modules/reviews/review-service.ts @ 33cca9a). Check the TS for exact filters."""
    review = db.scalar(
        select(Review).where(
            Review.user_id == user_id, Review.restaurant_id == restaurant_id, Review.deleted_at.is_(None)
        )
    )
    if review is None:
        return None
    # Same fields as the TS `select`: id, rating, comment, status.
    return plain({"id": review.id, "rating": review.rating, "comment": review.comment, "status": review.status})


def to_fixed_2(value: float) -> float:
    """Number(value.toFixed(2)) as in JavaScript: half-up on the exact binary value (Python's round() is half-even)."""
    return float(Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def recalculate_restaurant_rating(db: Session, restaurant_id: str) -> None:
    """Port of recalculateRestaurantRating(): average/count of PUBLISHED, non-deleted reviews. Does not commit."""
    average, total = db.execute(
        select(func.avg(Review.rating), func.count(Review.rating)).where(
            Review.restaurant_id == restaurant_id,
            Review.status == ReviewStatus.PUBLISHED,
            Review.deleted_at.is_(None),
        )
    ).one()
    restaurant = db.get(Restaurant, restaurant_id)
    if restaurant is None:
        return
    restaurant.rating_average = to_fixed_2(float(average or 0))
    restaurant.rating_count = int(total or 0)
    db.flush()


def _edited_status(existing: ReviewStatus) -> tuple[ReviewStatus, str | None]:
    """A published review stays published; any other status goes back to moderation."""
    if existing == ReviewStatus.PUBLISHED:
        return ReviewStatus.PUBLISHED, None
    return ReviewStatus.PENDING, EDITED_PENDING_REASON


def _find_active_restaurant(db: Session, id_or_slug: str) -> Restaurant | None:
    return db.scalar(
        select(Restaurant).where(
            or_(Restaurant.id == id_or_slug, Restaurant.slug == id_or_slug),
            Restaurant.is_active.is_(True),
            Restaurant.deleted_at.is_(None),
        )
    )


def _commit_rating_change(db: Session, restaurant_id: str) -> None:
    recalculate_restaurant_rating(db, restaurant_id)
    db.commit()
    invalidate(CATALOG_CACHE)


def create_or_update_review(db: Session, user_id: str, id_or_slug: str, data: ReviewInput) -> dict[str, Any]:
    """Port of createOrUpdateReview(). One review per (user, restaurant): a second post edits it (and revives it)."""
    restaurant = _find_active_restaurant(db, id_or_slug)
    if restaurant is None:
        raise AppError("NOT_FOUND", "Restaurant not found.", 404)

    review = db.scalar(select(Review).where(Review.user_id == user_id, Review.restaurant_id == restaurant.id))
    if review is not None:
        review.status, review.moderation_reason = _edited_status(review.status)
        review.rating = data.rating
        review.comment = data.comment
        review.deleted_at = None
    else:
        review = Review(
            user_id=user_id,
            restaurant_id=restaurant.id,
            rating=data.rating,
            comment=data.comment,
            status=ReviewStatus.PUBLISHED,
        )
        db.add(review)
    db.flush()
    _commit_rating_change(db, restaurant.id)
    return review_to_dict(review)


def _find_own_live_review(db: Session, user_id: str, review_id: str) -> Review | None:
    return db.scalar(
        select(Review).where(Review.id == review_id, Review.user_id == user_id, Review.deleted_at.is_(None))
    )


def update_own_review(db: Session, user_id: str, review_id: str, data: ReviewInput) -> dict[str, Any]:
    """Port of updateOwnReview(): only the author's non-deleted review."""
    review = _find_own_live_review(db, user_id, review_id)
    if review is None:
        raise AppError("NOT_FOUND", "Review not found.", 404)
    review.status, review.moderation_reason = _edited_status(review.status)
    review.rating = data.rating
    review.comment = data.comment
    db.flush()
    _commit_rating_change(db, review.restaurant_id)
    return review_to_dict(review)


def delete_own_review(db: Session, user_id: str, review_id: str, now: datetime | None = None) -> None:
    """Port of deleteOwnReview(): soft delete, then refresh the restaurant's rating."""
    review = _find_own_live_review(db, user_id, review_id)
    if review is None:
        raise AppError("NOT_FOUND", "Review not found.", 404)
    review.deleted_at = now or utcnow()
    db.flush()
    _commit_rating_change(db, review.restaurant_id)
