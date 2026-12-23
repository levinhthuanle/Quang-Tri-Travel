"""Public restaurant catalog (port of src/modules/catalog/restaurant-service.ts @ 33cca9a)."""

import math
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.cache import CATALOG_CACHE, cached
from app.core.serialize import plain
from app.core.text import vi_sort_key
from app.models import Area, MenuCategory, Restaurant, Review, ReviewStatus, User
from app.modules.reviews import review_to_dict

from .schemas import RestaurantListQuery, ReviewListQuery

CATALOG_TTL_SECONDS = 300


def area_summary(area: Area) -> dict[str, Any]:
    """`areaSummarySelect` (src/modules/areas/area-presenters.ts)."""
    return {
        "id": area.id,
        "slug": area.slug,
        "nameVi": area.name_vi,
        "nameEn": area.name_en,
        "coverImageUrl": area.cover_image_url,
        "coverImageAlt": area.cover_image_alt,
        "coverImageCredit": area.cover_image_credit,
    }


def restaurant_card(restaurant: Restaurant) -> dict[str, Any]:
    """`RestaurantCard` = `restaurantListSelect` (first image only, tags sorted by name)."""
    # Card image: a photo of the place; a photographed menu only when there is no photo (real data, 2026-12-22).
    images = sorted(_sorted_images(restaurant), key=lambda image: image.kind == "menu")
    first_image = images[0] if images else None
    return plain(
        {
            "id": restaurant.id,
            "name": restaurant.name,
            "slug": restaurant.slug,
            "description": restaurant.description,
            "address": restaurant.address,
            "latitude": restaurant.latitude,
            "longitude": restaurant.longitude,
            "type": restaurant.type,
            "priceRange": restaurant.price_range,
            "minPrice": restaurant.min_price,
            "maxPrice": restaurant.max_price,
            "ratingAverage": restaurant.rating_average,
            "ratingCount": restaurant.rating_count,
            "isVegetarianFriendly": restaurant.is_vegetarian_friendly,
            "isSpicy": restaurant.is_spicy,
            "averageMealMinutes": restaurant.average_meal_minutes,
            "isDemo": restaurant.is_demo,
            "hasPriceInfo": restaurant.has_price_info,
            "phone": restaurant.phone,
            "area": area_summary(restaurant.area),
            "images": [{"url": first_image.url, "alt": first_image.alt}] if first_image else [],
            "tags": [{"name": tag.name} for tag in sorted(restaurant.tags, key=lambda tag: tag.name)],
        }
    )


# Relationship order_by only applies when a collection is first loaded; sort explicitly so objects already in the
# session (e.g. created in the same unit of work) come out in the Prisma order too.
def _sorted_images(restaurant: Restaurant) -> list:
    return sorted(restaurant.images, key=lambda image: image.sort_order)


def _active():
    return (Restaurant.is_active.is_(True), Restaurant.deleted_at.is_(None))


def _by_slug_or_id(slug_or_id: str):
    return (or_(Restaurant.id == slug_or_id, Restaurant.slug == slug_or_id), *_active())


def _load_catalog(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Restaurant)
        .where(*_active())
        .options(selectinload(Restaurant.area), selectinload(Restaurant.images), selectinload(Restaurant.tags))
        .order_by(Restaurant.rating_average.desc(), Restaurant.rating_count.desc(), Restaurant.name.asc())
    )
    return [restaurant_card(row) for row in rows]


def list_catalog_restaurants(db: Session) -> list[dict[str, Any]]:
    """Every active restaurant as a card, ordered by rating (cached 5 min). Treat the result as read-only."""
    return cached(CATALOG_CACHE, CATALOG_TTL_SECONDS, lambda: _load_catalog(db))


def _normalize_search(value: str) -> str:
    return value.strip().lower()


def filter_restaurant_catalog(catalog: list[dict[str, Any]], query: RestaurantListQuery) -> list[dict[str, Any]]:
    search = _normalize_search(query.q)

    def matches(restaurant: dict[str, Any]) -> bool:
        if search:
            haystack = [
                restaurant["name"],
                restaurant["description"],
                restaurant["address"],
                *(tag["name"] for tag in restaurant["tags"]),
            ]
            if not any(search in _normalize_search(value) for value in haystack):
                return False
        if query.area and restaurant["area"]["slug"] != query.area:
            return False
        if query.type and restaurant["type"] != query.type.value:
            return False
        if query.price_range and (
            not restaurant.get("hasPriceInfo", True) or restaurant["priceRange"] != query.price_range.value
        ):
            return False
        if query.vegetarian is not None and restaurant["isVegetarianFriendly"] != query.vegetarian:
            return False
        if query.spicy is not None and restaurant["isSpicy"] != query.spicy:
            return False
        return not (query.min_rating is not None and restaurant["ratingAverage"] < query.min_rating)

    return [restaurant for restaurant in catalog if matches(restaurant)]


def _pagination(page: int, limit: int, total: int) -> dict[str, int]:
    return {"page": page, "limit": limit, "total": total, "totalPages": max(1, math.ceil(total / limit))}


def list_restaurants(db: Session, query: RestaurantListQuery) -> dict[str, Any]:
    filtered = filter_restaurant_catalog(list_catalog_restaurants(db), query)
    skip = (query.page - 1) * query.limit
    return {
        "items": filtered[skip : skip + query.limit],
        "pagination": _pagination(query.page, query.limit, len(filtered)),
    }


def list_map_restaurants(db: Session, limit: int = 80) -> list[dict[str, Any]]:
    """Sorted by area name (vi), then rating desc, then name (vi)."""
    catalog = list_catalog_restaurants(db)
    ordered = sorted(
        catalog,
        key=lambda r: (vi_sort_key(r["area"]["nameVi"]), -r["ratingAverage"], vi_sort_key(r["name"])),
    )
    return ordered[:limit]


def _restaurant_scalars(restaurant: Restaurant) -> dict[str, Any]:
    return {
        "id": restaurant.id,
        "areaId": restaurant.area_id,
        "name": restaurant.name,
        "slug": restaurant.slug,
        "description": restaurant.description,
        "culturalStory": restaurant.cultural_story,
        "eatingTips": restaurant.eating_tips,
        "address": restaurant.address,
        "latitude": restaurant.latitude,
        "longitude": restaurant.longitude,
        "type": restaurant.type,
        "priceRange": restaurant.price_range,
        "averageMealMinutes": restaurant.average_meal_minutes,
        "ratingAverage": restaurant.rating_average,
        "ratingCount": restaurant.rating_count,
        "minPrice": restaurant.min_price,
        "maxPrice": restaurant.max_price,
        "isVegetarianFriendly": restaurant.is_vegetarian_friendly,
        "isSpicy": restaurant.is_spicy,
        "isActive": restaurant.is_active,
        "isDemo": restaurant.is_demo,
        "hasPriceInfo": restaurant.has_price_info,
        "phone": restaurant.phone,
        "stayId": restaurant.stay_id,
        "createdAt": restaurant.created_at,
        "updatedAt": restaurant.updated_at,
        "deletedAt": restaurant.deleted_at,
    }


def _menu_categories(categories: list[MenuCategory]) -> list[dict[str, Any]]:
    return [
        {
            "id": category.id,
            "restaurantId": category.restaurant_id,
            "name": category.name,
            "sortOrder": category.sort_order,
            "createdAt": category.created_at,
            "updatedAt": category.updated_at,
            "items": [
                {
                    "id": item.id,
                    "menuCategoryId": item.menu_category_id,
                    "name": item.name,
                    "description": item.description,
                    "price": item.price,
                    "isVegetarian": item.is_vegetarian,
                    "isSpicy": item.is_spicy,
                    "allergens": item.allergens,
                    "createdAt": item.created_at,
                    "updatedAt": item.updated_at,
                }
                for item in sorted(category.items, key=lambda item: item.price)
            ],
        }
        for category in sorted(categories, key=lambda category: category.sort_order)
    ]


def get_restaurant_by_slug_or_id(db: Session, slug_or_id: str) -> dict[str, Any] | None:
    """Full restaurant detail with area, images, tags, opening hours, menu and the 8 latest published reviews."""
    restaurant = db.scalar(
        select(Restaurant)
        .where(*_by_slug_or_id(slug_or_id))
        .options(
            selectinload(Restaurant.area),
            selectinload(Restaurant.images),
            selectinload(Restaurant.tags),
            selectinload(Restaurant.opening_hours),
            selectinload(Restaurant.menu_categories).selectinload(MenuCategory.items),
        )
        .limit(1)
    )
    if restaurant is None:
        return None

    reviews = db.scalars(
        select(Review)
        .where(
            Review.restaurant_id == restaurant.id,
            Review.status == ReviewStatus.PUBLISHED,
            Review.deleted_at.is_(None),
        )
        .options(selectinload(Review.user))
        .order_by(Review.created_at.desc())
        .limit(8)
    )

    return plain(
        {
            **_restaurant_scalars(restaurant),
            "area": area_summary(restaurant.area),
            "images": [
                {
                    "id": image.id,
                    "restaurantId": image.restaurant_id,
                    "url": image.url,
                    "alt": image.alt,
                    "sortOrder": image.sort_order,
                    "createdAt": image.created_at,
                }
                for image in _sorted_images(restaurant)
                if image.kind != "menu"
            ],
            "menuImages": [
                {"id": image.id, "url": image.url, "alt": image.alt, "sortOrder": image.sort_order}
                for image in _sorted_images(restaurant)
                if image.kind == "menu"
            ],
            "tags": [
                {"id": tag.id, "restaurantId": tag.restaurant_id, "name": tag.name, "createdAt": tag.created_at}
                for tag in sorted(restaurant.tags, key=lambda tag: tag.name)
            ],
            "openingHours": [
                {
                    "id": hour.id,
                    "restaurantId": hour.restaurant_id,
                    "dayOfWeek": hour.day_of_week,
                    "openTime": hour.open_time,
                    "closeTime": hour.close_time,
                    "breakStart": hour.break_start,
                    "breakEnd": hour.break_end,
                    "isClosed": hour.is_closed,
                    "createdAt": hour.created_at,
                    "updatedAt": hour.updated_at,
                }
                for hour in sorted(restaurant.opening_hours, key=lambda hour: hour.day_of_week)
            ],
            "menuCategories": _menu_categories(restaurant.menu_categories),
            "reviews": [
                {
                    **review_to_dict(review),
                    "user": {"fullName": review.user.full_name, "avatarUrl": review.user.avatar_url},
                }
                for review in reviews
            ],
        }
    )


def get_restaurant_menu(db: Session, slug_or_id: str) -> dict[str, Any] | None:
    restaurant = db.scalar(
        select(Restaurant)
        .where(*_by_slug_or_id(slug_or_id))
        .options(selectinload(Restaurant.menu_categories).selectinload(MenuCategory.items))
        .limit(1)
    )
    if restaurant is None:
        return None
    return plain(
        {
            "id": restaurant.id,
            "name": restaurant.name,
            "menuCategories": _menu_categories(restaurant.menu_categories),
        }
    )


def list_restaurant_reviews(db: Session, slug_or_id: str, query: ReviewListQuery) -> dict[str, Any] | None:
    restaurant = db.execute(select(Restaurant.id, Restaurant.name).where(*_by_slug_or_id(slug_or_id)).limit(1)).first()
    if restaurant is None:
        return None

    where = (Review.restaurant_id == restaurant.id, Review.status == query.status, Review.deleted_at.is_(None))
    skip = (query.page - 1) * query.limit
    rows = db.execute(
        select(Review, User.full_name, User.avatar_url)
        .join(User, User.id == Review.user_id)
        .where(*where)
        .order_by(Review.created_at.desc())
        .offset(skip)
        .limit(query.limit)
    ).all()
    total = db.scalar(select(func.count()).select_from(Review).where(*where)) or 0

    return plain(
        {
            "restaurant": {"id": restaurant.id, "name": restaurant.name},
            "items": [
                {
                    "id": review.id,
                    "rating": review.rating,
                    "comment": review.comment,
                    "status": review.status,
                    "createdAt": review.created_at,
                    "user": {"fullName": full_name, "avatarUrl": avatar_url},
                }
                for review, full_name, avatar_url in rows
            ],
            "pagination": _pagination(query.page, query.limit, total),
        }
    )
