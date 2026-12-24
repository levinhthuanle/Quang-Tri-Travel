"""Admin back office — port of src/modules/admin/admin-service.ts @ 33cca9a.

Response dicts mirror the Prisma `select` shapes of the TS (camelCase keys, same nesting and ordering).
"""

import math
from collections.abc import Iterable
from typing import Any

from sqlalchemy import ColumnElement, delete, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, invalidate
from app.core.errors import AppError
from app.core.serialize import plain
from app.core.text import slugify
from app.models import (
    Area,
    Favorite,
    FoodTour,
    FoodTourStop,
    MenuCategory,
    MenuItem,
    ModerationAction,
    ModerationActionType,
    OpeningHour,
    Restaurant,
    RestaurantImage,
    RestaurantTag,
    Review,
    ReviewStatus,
    User,
)
from app.models.entities import utcnow

from . import knowledge
from .content import camel, image_dicts, mark_edited
from .schemas import (
    AdminCreateRestaurantInput,
    AdminListQuery,
    AdminMenuItemInput,
    AdminModerateReviewInput,
    AdminReviewListQuery,
    AdminUpdateRestaurantInput,
    AdminUpdateUserInput,
)

ADMIN_ENUMS: dict[str, list[str]] = {
    "roles": ["USER", "PARTNER", "MODERATOR", "ADMIN"],
    "reviewStatuses": ["PUBLISHED", "HIDDEN", "FLAGGED"],
    "restaurantTypes": ["STREET_FOOD", "LOCAL_EATERY", "RESTAURANT", "CAFE", "MARKET_STALL", "DESSERT_SHOP"],
    "priceRanges": ["BUDGET", "MODERATE", "PREMIUM"],
}


# ---------------------------------------------------------------- helpers


def _pagination(query: AdminListQuery, total: int) -> dict[str, int]:
    return {
        "page": query.page,
        "limit": query.limit,
        "total": total,
        "totalPages": max(1, math.ceil(total / query.limit)),
    }


def _area_names(area: Area | None) -> dict[str, Any] | None:
    return None if area is None else {"nameVi": area.name_vi, "nameEn": area.name_en}


def create_unique_slug(db: Session, name: str) -> str:
    base = slugify(name, max_length=70) or "demo-restaurant"
    slug = base
    suffix = 2
    while db.scalar(select(Restaurant.id).where(Restaurant.slug == slug)) is not None:
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


def _default_opening_hours() -> list[OpeningHour]:
    return [OpeningHour(day_of_week=day, open_time="07:00", close_time="22:00", is_closed=False) for day in range(7)]


def _default_tags(data: AdminCreateRestaurantInput) -> list[str]:
    tags = ["local-food", "lunch", "dinner"]
    extra = [
        (data.is_vegetarian_friendly, "vegetarian"),
        (data.is_spicy, "spicy"),
        (data.type == "CAFE", "coffee"),
        (data.type == "DESSERT_SHOP", "dessert"),
        (data.type == "MARKET_STALL", "market"),
        (data.type == "STREET_FOOD", "street-food"),
    ]
    tags.extend(name for condition, name in extra if condition)
    return tags


def _normalize_tag_names(names: Iterable[str]) -> list[str]:
    return list(dict.fromkeys(name.strip() for name in names if name.strip()))


def _default_menu_items(data: AdminCreateRestaurantInput) -> list[AdminMenuItemInput]:
    average = max(15_000, _js_round((data.min_price + data.max_price) / 2))
    return [
        AdminMenuItemInput(
            name=f"{data.name} signature dish",
            description="Món do quản trị viên thêm.",
            price=average,
            is_vegetarian=data.is_vegetarian_friendly,
            is_spicy=data.is_spicy,
            allergens=[],
        )
    ]


def _js_round(value: float) -> int:
    """Math.round (half up), not Python's banker's rounding."""
    return math.floor(value + 0.5)


def _menu_items(items: list[AdminMenuItemInput]) -> list[MenuItem]:
    return [
        MenuItem(
            name=item.name,
            description=item.description or "Admin-created demo menu item.",
            price=item.price,
            is_vegetarian=item.is_vegetarian,
            is_spicy=item.is_spicy,
            allergens=list(item.allergens),
        )
        for item in items
    ]


def _signature_category(items: list[AdminMenuItemInput]) -> MenuCategory:
    return MenuCategory(name="Signature dishes", sort_order=1, items=_menu_items(items))


def _invalidate_catalog(restaurant_id: str | None = None) -> None:
    # Restaurant writes change the public catalog and the per-area place counts.
    invalidate(CATALOG_CACHE, AREAS_CACHE)
    if restaurant_id:
        knowledge.record_changed("restaurants", restaurant_id)


# ---------------------------------------------------------------- dashboard


def get_admin_dashboard(db: Session) -> dict[str, Any]:
    def count(model: type, *where: ColumnElement[bool]) -> int:
        return db.scalar(select(func.count()).select_from(model).where(*where)) or 0

    stats = {
        "users": count(User, User.deleted_at.is_(None)),
        "lockedUsers": count(User, User.deleted_at.is_(None), User.is_locked.is_(True)),
        "restaurants": count(Restaurant, Restaurant.deleted_at.is_(None)),
        "inactiveRestaurants": count(Restaurant, Restaurant.deleted_at.is_(None), Restaurant.is_active.is_(False)),
        "reviews": count(Review, Review.deleted_at.is_(None)),
        "hiddenReviews": count(Review, Review.deleted_at.is_(None), Review.status == ReviewStatus.HIDDEN),
        "flaggedReviews": count(Review, Review.deleted_at.is_(None), Review.status == ReviewStatus.FLAGGED),
        "tours": count(FoodTour, FoodTour.deleted_at.is_(None)),
    }

    reviews = db.scalars(
        select(Review)
        .where(Review.deleted_at.is_(None))
        .order_by(Review.created_at.desc())
        .limit(5)
        .options(selectinload(Review.user), selectinload(Review.restaurant).selectinload(Restaurant.area))
    ).all()
    tours = db.scalars(
        select(FoodTour)
        .where(FoodTour.deleted_at.is_(None))
        .order_by(FoodTour.created_at.desc())
        .limit(5)
        .options(selectinload(FoodTour.user), selectinload(FoodTour.area))
    ).all()

    return plain(
        {
            "stats": stats,
            "recentReviews": [
                {
                    "id": review.id,
                    "rating": review.rating,
                    "status": review.status,
                    "comment": review.comment,
                    "createdAt": review.created_at,
                    "user": {"fullName": review.user.full_name, "email": review.user.email},
                    "restaurant": {"name": review.restaurant.name, "area": _area_names(review.restaurant.area)},
                }
                for review in reviews
            ],
            "recentTours": [
                {
                    "id": tour.id,
                    "title": tour.title,
                    "totalCost": tour.total_cost,
                    "createdAt": tour.created_at,
                    "user": {"fullName": tour.user.full_name, "email": tour.user.email},
                    "area": _area_names(tour.area),
                }
                for tour in tours
            ],
        }
    )


# ---------------------------------------------------------------- restaurants


def _restaurant_options() -> list[Any]:
    return [
        selectinload(Restaurant.images),
        selectinload(Restaurant.tags),
        selectinload(Restaurant.menu_categories).selectinload(MenuCategory.items),
        selectinload(Restaurant.area),
    ]


def _counts(db: Session, column: Any, ids: list[str]) -> dict[str, int]:
    if not ids:
        return {}
    rows = db.execute(select(column, func.count()).where(column.in_(ids)).group_by(column)).all()
    return {key: value for key, value in rows}


def _restaurant_dicts(db: Session, restaurants: list[Restaurant]) -> list[dict[str, Any]]:
    """`adminRestaurantSelect` for a batch of rows (the `_count`s are fetched in three grouped queries)."""
    ids = [restaurant.id for restaurant in restaurants]
    reviews = _counts(db, Review.restaurant_id, ids)
    favorites = _counts(db, Favorite.restaurant_id, ids)
    stops = _counts(db, FoodTourStop.restaurant_id, ids)
    return [
        plain(
            {
                "id": r.id,
                "name": r.name,
                "slug": r.slug,
                "description": r.description,
                "address": r.address,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "type": r.type,
                "priceRange": r.price_range,
                "minPrice": r.min_price,
                "maxPrice": r.max_price,
                "ratingAverage": r.rating_average,
                "ratingCount": r.rating_count,
                "averageMealMinutes": r.average_meal_minutes,
                "isVegetarianFriendly": r.is_vegetarian_friendly,
                "isSpicy": r.is_spicy,
                "isActive": r.is_active,
                "isDemo": r.is_demo,
                "culturalStory": r.cultural_story,
                "eatingTips": r.eating_tips,
                "phone": r.phone,
                "hasPriceInfo": r.has_price_info,
                "stayId": r.stay_id,
                "editedFields": list(r.edited_fields or []),
                "editedAt": r.edited_at,
                "updatedAt": r.updated_at,
                "createdAt": r.created_at,
                "images": image_dicts(r.images),
                "tags": [{"id": tag.id, "name": tag.name} for tag in sorted(r.tags, key=lambda tag: tag.name)],
                "menuCategories": [
                    {
                        "id": category.id,
                        "name": category.name,
                        "sortOrder": category.sort_order,
                        "items": [
                            {
                                "id": item.id,
                                "name": item.name,
                                "description": item.description,
                                "price": item.price,
                                "isVegetarian": item.is_vegetarian,
                                "isSpicy": item.is_spicy,
                                "allergens": item.allergens,
                            }
                            for item in sorted(category.items, key=lambda item: item.created_at)
                        ],
                    }
                    for category in sorted(r.menu_categories, key=lambda category: category.sort_order)
                ],
                "area": {"id": r.area.id, "slug": r.area.slug, "nameVi": r.area.name_vi, "nameEn": r.area.name_en},
                "_count": {
                    "reviews": reviews.get(r.id, 0),
                    "favorites": favorites.get(r.id, 0),
                    "tourStops": stops.get(r.id, 0),
                },
            }
        )
        for r in restaurants
    ]


def _load_admin_restaurant(db: Session, restaurant_id: str) -> dict[str, Any]:
    db.expire_all()
    restaurant = db.scalar(select(Restaurant).where(Restaurant.id == restaurant_id).options(*_restaurant_options()))
    if restaurant is None:
        raise AppError("NOT_FOUND", "Restaurant not found.", 404)
    return _restaurant_dicts(db, [restaurant])[0]


def get_admin_restaurant(db: Session, restaurant_id: str) -> dict[str, Any]:
    return _load_admin_restaurant(db, restaurant_id)


def list_admin_restaurants(db: Session, query: AdminListQuery) -> dict[str, Any]:
    where: list[ColumnElement[bool]] = [Restaurant.deleted_at.is_(None)]
    if query.area_id:
        where.append(Restaurant.area_id == query.area_id)
    if query.active is not None:
        where.append(Restaurant.is_active.is_(query.active))
    if query.q:
        where.append(
            or_(
                Restaurant.name.icontains(query.q, autoescape=True),
                Restaurant.address.icontains(query.q, autoescape=True),
                Restaurant.area.has(Area.name_vi.icontains(query.q, autoescape=True)),
            )
        )
    items = db.scalars(
        select(Restaurant)
        .where(*where)
        .order_by(Restaurant.is_active.asc(), Restaurant.updated_at.desc())
        .offset((query.page - 1) * query.limit)
        .limit(query.limit)
        .options(*_restaurant_options())
    ).all()
    total = db.scalar(select(func.count()).select_from(Restaurant).where(*where)) or 0
    return {"items": _restaurant_dicts(db, list(items)), "pagination": _pagination(query, total)}


def _price_error() -> AppError:
    return AppError("MIN_PRICE_GT_MAX_PRICE", "Minimum price cannot be greater than maximum price.", 422)


def create_admin_restaurant(
    db: Session, data: AdminCreateRestaurantInput, actor_id: str | None = None
) -> dict[str, Any]:
    if data.min_price > data.max_price:
        raise _price_error()
    if db.get(Area, data.area_id) is None:
        raise AppError("AREA_NOT_FOUND", "Area not found.", 404, {"areaId": "Area not found."})

    restaurant = Restaurant(
        area_id=data.area_id,
        name=data.name,
        description=data.description,
        address=data.address,
        latitude=data.latitude,
        longitude=data.longitude,
        type=data.type,
        price_range=data.price_range,
        average_meal_minutes=data.average_meal_minutes,
        min_price=data.min_price,
        max_price=data.max_price,
        is_vegetarian_friendly=data.is_vegetarian_friendly,
        is_spicy=data.is_spicy,
        is_active=data.is_active,
        has_price_info=data.has_price_info,
        phone=data.phone,
        slug=create_unique_slug(db, data.name),
        cultural_story=data.cultural_story,
        eating_tips=data.eating_tips,
        is_demo=False,  # created by staff = real venue
    )
    if data.image_url:
        restaurant.images = [
            RestaurantImage(url=data.image_url, alt=data.image_alt or f"{data.name} restaurant image", sort_order=1)
        ]
    tag_names = data.tags if data.tags else _default_tags(data)
    restaurant.tags = [RestaurantTag(name=name) for name in _normalize_tag_names(tag_names)]
    restaurant.opening_hours = _default_opening_hours()
    if data.menu_items or data.has_price_info:
        restaurant.menu_categories = [_signature_category(data.menu_items or _default_menu_items(data))]
    # else: prices unknown (hasPriceInfo=false) -> no invented "signature dish"; the menu stays empty.
    restaurant.edited_fields = []
    mark_edited(restaurant, ["created"], actor_id)
    db.add(restaurant)
    db.commit()
    _invalidate_catalog(restaurant.id)
    return _load_admin_restaurant(db, restaurant.id)


_RESTAURANT_SCALARS = (
    "name",
    "description",
    "cultural_story",
    "eating_tips",
    "address",
    "latitude",
    "longitude",
    "type",
    "price_range",
    "average_meal_minutes",
    "min_price",
    "max_price",
    "is_vegetarian_friendly",
    "is_spicy",
    "is_active",
    "area_id",
    "has_price_info",
)


def update_admin_restaurant(
    db: Session, restaurant_id: str, data: AdminUpdateRestaurantInput, actor_id: str | None = None
) -> dict[str, Any]:
    restaurant = db.get(Restaurant, restaurant_id)
    if restaurant is None:
        raise AppError("NOT_FOUND", "Restaurant not found.", 404)
    if data.area_id is not None and db.get(Area, data.area_id) is None:
        raise AppError("AREA_NOT_FOUND", "Area not found.", 404, {"areaId": "Area not found."})
    next_min = data.min_price if data.min_price is not None else restaurant.min_price
    next_max = data.max_price if data.max_price is not None else restaurant.max_price
    if next_min > next_max:
        raise _price_error()

    edited: list[str] = []
    for field in _RESTAURANT_SCALARS:
        value = getattr(data, field)
        if value is not None:  # undefined in the TS: Prisma leaves the column untouched
            if getattr(restaurant, field) != value:
                edited.append(camel(field))
            setattr(restaurant, field, value)
    if "phone" in data.model_fields_set and (data.phone or None) != restaurant.phone:
        restaurant.phone = data.phone or None
        edited.append("phone")
    restaurant.updated_at = utcnow()

    if data.image_url is not None or data.image_alt is not None:
        current_url = db.scalar(
            select(RestaurantImage.url)
            .where(RestaurantImage.restaurant_id == restaurant_id)
            .order_by(RestaurantImage.sort_order.asc())
            .limit(1)
        )
        next_url = data.image_url or current_url
        edited.append("images")
        db.execute(delete(RestaurantImage).where(RestaurantImage.restaurant_id == restaurant_id))
        if next_url:
            db.add(
                RestaurantImage(
                    restaurant_id=restaurant_id, url=next_url, alt=data.image_alt or "Restaurant image", sort_order=1
                )
            )

    if data.tags is not None:
        db.execute(delete(RestaurantTag).where(RestaurantTag.restaurant_id == restaurant_id))
        db.add_all(RestaurantTag(restaurant_id=restaurant_id, name=name) for name in _normalize_tag_names(data.tags))
        edited.append("tags")

    if data.menu_items is not None:
        db.execute(delete(MenuCategory).where(MenuCategory.restaurant_id == restaurant_id))
        category = _signature_category(data.menu_items)
        category.restaurant_id = restaurant_id
        db.add(category)
        edited.append("menu")

    if edited:
        mark_edited(restaurant, edited, actor_id)
    db.commit()
    _invalidate_catalog(restaurant_id)
    return _load_admin_restaurant(db, restaurant_id)


def delete_admin_restaurant(db: Session, restaurant_id: str) -> dict[str, Any]:
    """Hard delete. Food tours that stop at the restaurant are deleted first (FoodTourStop → Restaurant is RESTRICT);
    images, tags, hours, menu, reviews (+ moderation actions) and favorites go by ON DELETE CASCADE."""
    restaurant = db.get(Restaurant, restaurant_id)
    if restaurant is None:
        raise AppError("NOT_FOUND", "Restaurant not found.", 404)
    result = {"id": restaurant.id, "name": restaurant.name}
    tour_ids = list(
        db.scalars(select(FoodTourStop.food_tour_id).where(FoodTourStop.restaurant_id == restaurant_id).distinct())
    )
    if tour_ids:
        db.execute(delete(FoodTour).where(FoodTour.id.in_(tour_ids)))
    db.execute(delete(Restaurant).where(Restaurant.id == restaurant_id))
    db.commit()
    db.expire_all()
    _invalidate_catalog()
    return {"deleted": True, **result, "deletedFoodTours": len(tour_ids)}


# ---------------------------------------------------------------- users


def _user_dicts(db: Session, users: list[User]) -> list[dict[str, Any]]:
    ids = [user.id for user in users]
    reviews = _counts(db, Review.user_id, ids)
    favorites = _counts(db, Favorite.user_id, ids)
    tours = _counts(db, FoodTour.user_id, ids)
    return [
        plain(
            {
                "id": user.id,
                "email": user.email,
                "fullName": user.full_name,
                "role": user.role,
                "isLocked": user.is_locked,
                "isGuest": user.is_guest,
                "createdAt": user.created_at,
                "_count": {
                    "reviews": reviews.get(user.id, 0),
                    "favorites": favorites.get(user.id, 0),
                    "foodTours": tours.get(user.id, 0),
                },
            }
        )
        for user in users
    ]


def list_admin_users(db: Session, query: AdminListQuery) -> dict[str, Any]:
    where: list[ColumnElement[bool]] = [User.deleted_at.is_(None)]
    if query.q:
        where.append(
            or_(User.email.icontains(query.q, autoescape=True), User.full_name.icontains(query.q, autoescape=True))
        )
    users = db.scalars(
        select(User)
        .where(*where)
        .order_by(User.role.asc(), User.created_at.desc())
        .offset((query.page - 1) * query.limit)
        .limit(query.limit)
    ).all()
    total = db.scalar(select(func.count()).select_from(User).where(*where)) or 0
    return {"items": _user_dicts(db, list(users)), "pagination": _pagination(query, total)}


def update_admin_user(db: Session, user_id: str, data: AdminUpdateUserInput, actor_id: str) -> dict[str, Any]:
    if user_id == actor_id and data.is_locked is True:
        raise AppError("CANNOT_LOCK_SELF", "Admins cannot lock their own current account.", 400)
    if user_id == actor_id and data.role is not None and data.role != "ADMIN":
        raise AppError("CANNOT_DEMOTE_SELF", "Admins cannot remove their own admin role.", 400)

    user = db.scalar(select(User).where(User.id == user_id, User.deleted_at.is_(None)))
    if user is None:
        raise AppError("NOT_FOUND", "User not found.", 404)
    if data.role is not None:
        user.role = data.role
    if data.is_locked is not None:
        user.is_locked = data.is_locked
    user.updated_at = utcnow()
    db.commit()
    return _user_dicts(db, [user])[0]


# ---------------------------------------------------------------- reviews


def _review_dict(review: Review) -> dict[str, Any]:
    restaurant = review.restaurant
    return plain(
        {
            "id": review.id,
            "rating": review.rating,
            "comment": review.comment,
            "status": review.status,
            "moderationReason": review.moderation_reason,
            "createdAt": review.created_at,
            "updatedAt": review.updated_at,
            "user": {"id": review.user.id, "fullName": review.user.full_name, "email": review.user.email},
            "restaurantId": review.restaurant_id,
            "restaurant": {
                "id": restaurant.id,
                "name": restaurant.name,
                "slug": restaurant.slug,
                "area": _area_names(restaurant.area),
            },
        }
    )


def _review_options() -> list[Any]:
    return [selectinload(Review.user), selectinload(Review.restaurant).selectinload(Restaurant.area)]


def list_admin_reviews(db: Session, query: AdminReviewListQuery) -> dict[str, Any]:
    where: list[ColumnElement[bool]] = [Review.deleted_at.is_(None)]
    if query.status is not None:
        where.append(Review.status == query.status)
    if query.q:
        q = query.q
        where.append(
            or_(
                Review.comment.icontains(q, autoescape=True),
                Review.user.has(User.full_name.icontains(q, autoescape=True)),
                Review.user.has(User.email.icontains(q, autoescape=True)),
                Review.restaurant.has(Restaurant.name.icontains(q, autoescape=True)),
            )
        )
    reviews = db.scalars(
        select(Review)
        .where(*where)
        .order_by(Review.status.asc(), Review.created_at.desc())
        .offset((query.page - 1) * query.limit)
        .limit(query.limit)
        .options(*_review_options())
    ).all()
    total = db.scalar(select(func.count()).select_from(Review).where(*where)) or 0
    return {"items": [_review_dict(review) for review in reviews], "pagination": _pagination(query, total)}


_ACTION_BY_STATUS = {
    ReviewStatus.PUBLISHED: ModerationActionType.PUBLISH_REVIEW,
    ReviewStatus.HIDDEN: ModerationActionType.HIDE_REVIEW,
}


def moderate_admin_review(
    db: Session, review_id: str, data: AdminModerateReviewInput, moderator_id: str
) -> dict[str, Any]:
    review = db.get(Review, review_id)
    if review is None:
        raise AppError("NOT_FOUND", "Review not found.", 404)
    status = ReviewStatus(data.status)
    review.status = status
    review.moderation_reason = data.reason
    review.updated_at = utcnow()
    db.add(
        ModerationAction(
            moderator_id=moderator_id,
            review_id=review_id,
            action=_ACTION_BY_STATUS.get(status, ModerationActionType.FLAG_REVIEW),
            reason=data.reason,
        )
    )
    db.flush()

    average, rating_count = db.execute(
        select(func.avg(Review.rating), func.count(Review.rating)).where(
            Review.restaurant_id == review.restaurant_id,
            Review.status == ReviewStatus.PUBLISHED,
            Review.deleted_at.is_(None),
        )
    ).one()
    restaurant = db.get(Restaurant, review.restaurant_id)
    restaurant.rating_average = round(float(average or 0), 2)
    restaurant.rating_count = rating_count
    db.commit()
    invalidate(CATALOG_CACHE)

    db.expire_all()
    loaded = db.scalar(select(Review).where(Review.id == review_id).options(*_review_options()))
    return _review_dict(loaded)


# ---------------------------------------------------------------- areas


def list_admin_area_options(db: Session) -> list[dict[str, Any]]:
    """Area options for the restaurant form (all areas, active or not)."""
    areas = db.scalars(select(Area).order_by(Area.sort_order.asc(), Area.name_vi.asc())).all()
    return [
        {
            "id": area.id,
            "slug": area.slug,
            "nameVi": area.name_vi,
            "nameEn": area.name_en,
            "latitude": area.latitude,
            "longitude": area.longitude,
            "isActive": area.is_active,
        }
        for area in areas
    ]
