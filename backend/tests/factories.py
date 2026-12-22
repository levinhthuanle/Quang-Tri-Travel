"""Tiny factories for API tests (no extra dependency)."""

import uuid
from itertools import count

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import Area, PriceRange, Restaurant, RestaurantImage, RestaurantTag, RestaurantType, User, UserRole

_seq = count(1)


def _uid() -> str:
    """Unique per process: parallel test runs share the vqt_test database."""
    return uuid.uuid4().hex[:8]


def make_area(db: Session, **overrides) -> Area:
    n = next(_seq)
    area = Area(
        slug=overrides.pop("slug", f"area-{n}-{_uid()}"),
        name_vi=overrides.pop("name_vi", f"Khu vực {n}"),
        name_en=overrides.pop("name_en", f"Area {n}"),
        summary_vi="Tóm tắt",
        summary_en="Summary",
        cover_image_url="/images/areas/x/cover.jpg",
        cover_image_alt="Ảnh",
        latitude=overrides.pop("latitude", 17.0),
        longitude=overrides.pop("longitude", 106.8),
        sort_order=overrides.pop("sort_order", n),
        **overrides,
    )
    db.add(area)
    db.flush()
    return area


def make_restaurant(db: Session, area: Area, **overrides) -> Restaurant:
    n = next(_seq)
    tags = overrides.pop("tags", ["local-food"])
    restaurant = Restaurant(
        area_id=area.id,
        name=overrides.pop("name", f"Quán {n}"),
        slug=overrides.pop("slug", f"quan-{n}-{_uid()}"),
        description="Mô tả",
        cultural_story="Câu chuyện",
        eating_tips="Mẹo",
        address="Địa chỉ",
        latitude=overrides.pop("latitude", 17.0),
        longitude=overrides.pop("longitude", 106.8),
        type=overrides.pop("type", RestaurantType.LOCAL_EATERY),
        price_range=overrides.pop("price_range", PriceRange.BUDGET),
        average_meal_minutes=30,
        min_price=20_000,
        max_price=50_000,
        rating_average=overrides.pop("rating_average", 4.5),
        rating_count=overrides.pop("rating_count", 10),
        **overrides,
    )
    restaurant.images = [RestaurantImage(url="/images/demo/food/Pho%20Bo.jpg", alt="Phở", sort_order=1)]
    restaurant.tags = [RestaurantTag(name=tag) for tag in tags]
    db.add(restaurant)
    db.flush()
    return restaurant


def make_user(db: Session, *, role: UserRole = UserRole.USER, password: str = "secret123", **overrides) -> User:
    n = next(_seq)
    user = User(
        email=overrides.pop("email", f"user{n}-{_uid()}@example.com"),
        full_name=overrides.pop("full_name", f"User {n}"),
        password_hash=hash_password(password),
        role=role,
        **overrides,
    )
    db.add(user)
    db.flush()
    return user
