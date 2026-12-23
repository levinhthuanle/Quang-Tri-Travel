from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.core.serialize import plain
from app.models import Favorite, Restaurant


def is_favorite(db: Session, user_id: str, restaurant_id: str) -> bool:
    """Port of isFavorite() (src/modules/favorites/favorite-service.ts @ 33cca9a)."""
    return (
        db.scalar(select(Favorite).where(Favorite.user_id == user_id, Favorite.restaurant_id == restaurant_id))
        is not None
    )


def count_favorites(db: Session, user_id: str) -> int:
    """Port of countFavorites() (src/modules/favorites/favorite-count.ts @ 33cca9a)."""
    return db.scalar(select(func.count()).select_from(Favorite).where(Favorite.user_id == user_id)) or 0


def _favorite_row(favorite: Favorite) -> dict[str, Any]:
    return plain({"userId": favorite.user_id, "restaurantId": favorite.restaurant_id, "createdAt": favorite.created_at})


def _restaurant_summary(restaurant: Restaurant) -> dict[str, Any]:
    area = restaurant.area
    first_image = min(restaurant.images, key=lambda image: image.sort_order, default=None)
    return {
        "id": restaurant.id,
        "name": restaurant.name,
        "slug": restaurant.slug,
        "description": restaurant.description,
        "minPrice": restaurant.min_price,
        "maxPrice": restaurant.max_price,
        "ratingAverage": restaurant.rating_average,
        "averageMealMinutes": restaurant.average_meal_minutes,
        "hasPriceInfo": restaurant.has_price_info,
        "area": {
            "id": area.id,
            "slug": area.slug,
            "nameVi": area.name_vi,
            "nameEn": area.name_en,
            "coverImageUrl": area.cover_image_url,
            "coverImageAlt": area.cover_image_alt,
            "coverImageCredit": area.cover_image_credit,
        },
        "images": [] if first_image is None else [{"url": first_image.url, "alt": first_image.alt}],
        "tags": [{"name": tag.name} for tag in sorted(restaurant.tags, key=lambda tag: tag.name)],
    }


def list_favorites(db: Session, user_id: str) -> list[dict[str, Any]]:
    """Port of listFavorites(): newest first, with a restaurant summary (first image, tags by name)."""
    favorites = db.scalars(
        select(Favorite)
        .where(Favorite.user_id == user_id)
        .order_by(Favorite.created_at.desc())
        .options(
            selectinload(Favorite.restaurant).selectinload(Restaurant.area),
            selectinload(Favorite.restaurant).selectinload(Restaurant.images),
            selectinload(Favorite.restaurant).selectinload(Restaurant.tags),
        )
    ).all()
    return [
        {**_favorite_row(favorite), "restaurant": _restaurant_summary(favorite.restaurant)} for favorite in favorites
    ]


def add_favorite(db: Session, user_id: str, restaurant_id: str) -> dict[str, Any]:
    """Port of addFavorite(): only active, non-deleted restaurants; idempotent (upsert)."""
    restaurant = db.scalar(
        select(Restaurant.id).where(
            Restaurant.id == restaurant_id, Restaurant.is_active.is_(True), Restaurant.deleted_at.is_(None)
        )
    )
    if restaurant is None:
        raise AppError("NOT_FOUND", "Restaurant not found.", 404)

    db.execute(insert(Favorite).values(user_id=user_id, restaurant_id=restaurant_id).on_conflict_do_nothing())
    db.commit()
    favorite = db.scalar(
        select(Favorite)
        .where(Favorite.user_id == user_id, Favorite.restaurant_id == restaurant_id)
        .execution_options(populate_existing=True)
    )
    return _favorite_row(favorite)


def remove_favorite(db: Session, user_id: str, restaurant_id: str) -> None:
    """Port of removeFavorite(): removing a missing favorite is not an error."""
    db.execute(delete(Favorite).where(Favorite.user_id == user_id, Favorite.restaurant_id == restaurant_id))
    db.commit()
