"""Demo seed for Về Quảng Trị (port of frontend/prisma/seed.ts @ 33cca9a).

Wipes the database and loads the real tourism areas (quang_tri.json) plus FICTIONAL demo restaurants (isDemo = true),
users, reviews,
favorites and tours. Deterministic (seeded RNG). Refuses to run in production or against a non-local database
unless explicitly allowed (ALLOW_DEMO_SEED / ALLOW_REMOTE_SEED).
"""

import json
import os
import random
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from sqlalchemy import delete
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.core.text import slugify
from app.models import (
    Area,
    AuthAccount,
    Favorite,
    FoodTour,
    FoodTourStop,
    Locale,
    MealType,
    MenuCategory,
    MenuItem,
    ModerationAction,
    ModerationActionType,
    OpeningHour,
    PriceRange,
    Restaurant,
    RestaurantImage,
    RestaurantTag,
    RestaurantType,
    Review,
    ReviewImage,
    ReviewStatus,
    TourStatus,
    TransportMode,
    User,
    UserPreference,
    UserRole,
)

DEMO_PASSWORD = "VeQuangTri@123"
DEMO_EMAIL_DOMAIN = "vequangtri.demo"
DATA = json.loads((Path(__file__).parent / "quang_tri.json").read_text(encoding="utf-8"))
LOCAL_DB_HOSTS = {"localhost", "127.0.0.1", "::1", "postgres"}  # "postgres" = docker-compose service

CUISINE_TAGS = [
    "local-food", "street-food", "seafood", "vegetarian", "spicy", "breakfast", "lunch", "dinner",
    "coffee", "dessert", "market", "family-friendly", "heritage", "budget",
]  # fmt: skip
FIRST_NAMES = [
    "An",
    "Bảo",
    "Chi",
    "Dũng",
    "Giang",
    "Hạnh",
    "Khoa",
    "Linh",
    "Minh",
    "Nam",
    "Phương",
    "Quân",
    "Thảo",
    "Trang",
    "Vy",
]
LAST_NAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Võ", "Đặng", "Bùi"]


def assert_seed_allowed() -> None:
    settings = get_settings()
    if settings.is_production and os.environ.get("ALLOW_DEMO_SEED") != "true":
        raise SystemExit(
            "Refusing to seed demo data with APP_ENV=production. Set ALLOW_DEMO_SEED=true for staging only."
        )
    assert_local_database()


def assert_local_database() -> None:
    """Refuse to write to a non-local database (protects the Neon database) unless ALLOW_REMOTE_SEED=true."""
    host = make_url(get_settings().sqlalchemy_url).host or ""
    if host not in LOCAL_DB_HOSTS and os.environ.get("ALLOW_REMOTE_SEED") != "true":
        raise SystemExit(
            f"Refusing to wipe and seed a non-local database ({host}). Set ALLOW_REMOTE_SEED=true if intended."
        )


def opening_hours_for(index: int, restaurant_type: RestaurantType) -> list[OpeningHour]:
    hours = []
    for day in range(7):
        if index % 9 == 4 and day == 1:
            hours.append(OpeningHour(day_of_week=day, open_time="00:00", close_time="00:00", is_closed=True))
        elif restaurant_type == RestaurantType.LOCAL_EATERY and index % 2 == 0:
            hours.append(OpeningHour(day_of_week=day, open_time="05:30", close_time="10:30"))
        elif restaurant_type == RestaurantType.DESSERT_SHOP:
            hours.append(OpeningHour(day_of_week=day, open_time="14:00", close_time="23:00"))
        elif restaurant_type == RestaurantType.RESTAURANT:
            hours.append(
                OpeningHour(
                    day_of_week=day, open_time="10:00", close_time="22:00", break_start="14:00", break_end="16:30"
                )
            )
        else:
            hours.append(OpeningHour(day_of_week=day, open_time="06:30", close_time="22:00"))
    return hours


def clear_database(db: Session) -> None:
    for model in (
        ModerationAction, FoodTourStop, FoodTour, Favorite, ReviewImage, Review, MenuItem, MenuCategory,
        OpeningHour, RestaurantTag, RestaurantImage, Restaurant, Area, AuthAccount, UserPreference, User,
    ):  # fmt: skip
        db.execute(delete(model))
    db.flush()


def seed_users(db: Session, rng: random.Random) -> list[User]:
    password_hash = hash_password(DEMO_PASSWORD)
    accounts = [
        (f"admin@{DEMO_EMAIL_DOMAIN}", "Quản trị Về Quảng Trị", UserRole.ADMIN),
        (f"moderator@{DEMO_EMAIL_DOMAIN}", "Kiểm duyệt viên", UserRole.MODERATOR),
        (f"partner@{DEMO_EMAIL_DOMAIN}", "Chủ cơ sở Demo", UserRole.PARTNER),
        (f"user@{DEMO_EMAIL_DOMAIN}", "Du khách Demo", UserRole.USER),
    ]
    accounts += [
        (f"du.khach.{n:03d}@{DEMO_EMAIL_DOMAIN}", f"{rng.choice(LAST_NAMES)} {rng.choice(FIRST_NAMES)}", UserRole.USER)
        for n in range(1, 37)
    ]
    users = []
    for email, full_name, role in accounts:
        user = User(
            email=email,
            full_name=full_name,
            password_hash=password_hash,
            role=role,
            preferred_locale=Locale.vi,
            avatar_url=f"https://api.dicebear.com/9.x/initials/svg?seed={quote(full_name)}",
            preference=UserPreference(
                spicy_level=rng.randint(0, 5),
                vegetarian=rng.random() > 0.8,
                preferred_price_range=rng.choice(list(PriceRange)),
                preferred_transport=rng.choice([TransportMode.MOTORBIKE, TransportMode.CAR, TransportMode.MOTORBIKE]),
                cuisines=rng.sample(CUISINE_TAGS, rng.randint(3, 6)),
                allergies=rng.sample(["peanut", "seafood", "dairy", "egg", "soy"], rng.randint(0, 1)),
            ),
        )
        db.add(user)
        users.append(user)
    db.flush()
    return users


def seed_areas(db: Session) -> list[Area]:
    areas = []
    for index, item in enumerate(DATA["areas"]):
        area = Area(
            slug=item["slug"],
            name_vi=item["nameVi"],
            name_en=item["nameEn"],
            summary_vi=item["summaryVi"],
            summary_en=item["summaryEn"],
            description_vi=item["descriptionVi"],
            description_en=item["descriptionEn"],
            cover_image_url=f"/images/areas/{item['slug']}/cover.jpg",
            cover_image_alt=item["coverImageAlt"],
            cover_image_credit=item["coverImageCredit"],
            latitude=item["latitude"],
            longitude=item["longitude"],
            sort_order=index,
            is_active=True,
            is_featured=item["isFeatured"],
        )
        db.add(area)
        areas.append(area)
    db.flush()
    return areas


def seed_restaurants(db: Session, areas: list[Area]) -> list[Restaurant]:
    by_slug = {area.slug: area for area in areas}
    restaurants = []
    for index, item in enumerate(DATA["restaurants"]):
        area = by_slug[item["areaSlug"]]
        rtype = RestaurantType(item["type"])
        restaurant = Restaurant(
            area_id=area.id,
            name=item["name"],
            slug=slugify(item["name"]),
            description=f"{item['description']} (Địa điểm minh họa – dữ liệu demo.)",
            cultural_story=item["culturalStory"],
            eating_tips=item["eatingTips"],
            address=f"{item['street']}, {area.name_vi}, Quảng Trị (địa chỉ minh họa)",
            latitude=round(area.latitude + item["offset"][0], 6),
            longitude=round(area.longitude + item["offset"][1], 6),
            type=rtype,
            price_range=PriceRange(item["priceRange"]),
            average_meal_minutes=item["averageMealMinutes"],
            min_price=item["minPrice"],
            max_price=item["maxPrice"],
            is_vegetarian_friendly=item["vegetarian"],
            is_spicy=item["spicy"],
            is_active=True,
            is_demo=True,
            images=[
                RestaurantImage(
                    url=f"/images/demo/food/{quote(item['photo'])}",
                    alt=f"{item['name']} – ảnh minh họa món ăn",
                    sort_order=1,
                )
            ],
            tags=[RestaurantTag(name=tag) for tag in item["tags"]],
            opening_hours=opening_hours_for(index, rtype),
            menu_categories=[
                MenuCategory(
                    name="Món đặc trưng",
                    sort_order=1,
                    items=[
                        MenuItem(
                            name=menu["name"],
                            description=f"Món minh họa của {item['name']}.",
                            price=menu["price"],
                            is_vegetarian=menu.get("vegetarian", item["vegetarian"]),
                            is_spicy=menu.get("spicy", False),
                            allergens=menu.get("allergens", []),
                        )
                        for menu in item["menu"]
                    ],
                )
            ],
        )
        db.add(restaurant)
        restaurants.append(restaurant)
    db.flush()
    return restaurants


def seed_reviews(db: Session, rng: random.Random, users: list[User], restaurants: list[Restaurant]) -> list[Review]:
    reviewers = [user for user in users if user.role == UserRole.USER]
    pairs: set[tuple[str, str]] = set()
    reviews: list[Review] = []
    while len(reviews) < 140:
        user, restaurant = rng.choice(reviewers), rng.choice(restaurants)
        if (user.id, restaurant.id) in pairs:
            continue
        pairs.add((user.id, restaurant.id))
        n = len(reviews)
        status = (
            ReviewStatus.HIDDEN
            if n % 29 == 0
            else ReviewStatus.FLAGGED
            if n % 23 == 0
            else ReviewStatus.PENDING
            if n % 19 == 0
            else ReviewStatus.PUBLISHED
        )
        review = Review(
            user_id=user.id,
            restaurant_id=restaurant.id,
            rating=rng.randint(4, 5) if rng.random() > 0.25 else 3,
            status=status,
            comment=rng.choice(DATA["reviewComments"]),
        )
        db.add(review)
        reviews.append(review)
    db.flush()
    for restaurant in restaurants:
        published = [r for r in reviews if r.restaurant_id == restaurant.id and r.status == ReviewStatus.PUBLISHED]
        restaurant.rating_count = len(published)
        restaurant.rating_average = round(sum(r.rating for r in published) / len(published), 2) if published else 0
    db.flush()
    return reviews


def seed_favorites(db: Session, rng: random.Random, users: list[User], restaurants: list[Restaurant]) -> None:
    pairs: set[tuple[str, str]] = set()
    while len(pairs) < 80:
        pairs.add((rng.choice(users).id, rng.choice(restaurants).id))
    db.add_all(Favorite(user_id=user_id, restaurant_id=restaurant_id) for user_id, restaurant_id in pairs)
    db.flush()


def seed_tours(
    db: Session, rng: random.Random, users: list[User], areas: list[Area], restaurants: list[Restaurant]
) -> int:
    travelers = [user for user in users if user.role == UserRole.USER]
    areas_with_food = [area for area in areas if sum(r.area_id == area.id for r in restaurants) >= 3]
    meal_types = [MealType.BREAKFAST, MealType.LUNCH, MealType.SNACK, MealType.DINNER]
    stop_minutes = [0, 250, 480, 690]
    for index in range(16):
        user = travelers[index % len(travelers)]
        area = areas_with_food[index % len(areas_with_food)]
        area_restaurants = [r for r in restaurants if r.area_id == area.id]
        stops = rng.sample(area_restaurants, min(4, len(area_restaurants)))
        start_at = datetime(2027, 3, 1 + index % 25, 0, 30, tzinfo=UTC).replace(tzinfo=None)
        total_cost = sum(round((s.min_price + s.max_price) / 2) for s in stops)
        db.add(
            FoodTour(
                user_id=user.id,
                area_id=area.id,
                is_demo=True,
                title=f"Một ngày ăn ngon ở {area.name_vi}",
                start_address=f"Trung tâm {area.name_vi}",
                start_latitude=area.latitude,
                start_longitude=area.longitude,
                start_at=start_at,
                duration_hours=12,
                number_of_days=1,
                number_of_people=rng.randint(1, 4),
                budget=total_cost + rng.randint(100_000, 400_000),
                transport_mode=rng.choice([TransportMode.MOTORBIKE, TransportMode.CAR]),
                preferences={
                    "preferredTags": rng.sample(CUISINE_TAGS, 3),
                    "maxDistanceKm": 20,
                    "allergySafeMode": True,
                },
                total_cost=total_cost,
                total_distance_km=round(rng.uniform(4, 25), 2),
                total_travel_minutes=rng.randint(30, 120),
                status=rng.choice([TourStatus.SAVED, TourStatus.COMPLETED]),
                stops=[
                    FoodTourStop(
                        restaurant_id=stop.id,
                        stop_order=i + 1,
                        meal_type=meal_types[i],
                        planned_arrival_at=start_at + timedelta(minutes=stop_minutes[i]),
                        estimated_meal_minutes=stop.average_meal_minutes,
                        estimated_travel_minutes=0 if i == 0 else rng.randint(10, 40),
                        distance_from_previous_km=0 if i == 0 else round(rng.uniform(0.5, 8), 2),
                        estimated_cost=round((stop.min_price + stop.max_price) / 2),
                        reason="Lịch trình minh họa (dữ liệu demo).",
                    )
                    for i, stop in enumerate(stops)
                ],
            )
        )
    db.flush()
    return 16


def seed_moderation(db: Session, users: list[User], reviews: list[Review]) -> None:
    moderator = next((user for user in users if user.role == UserRole.MODERATOR), None)
    if moderator is None:
        return
    for review in reviews:
        if review.status in (ReviewStatus.HIDDEN, ReviewStatus.FLAGGED):
            db.add(
                ModerationAction(
                    moderator_id=moderator.id,
                    review_id=review.id,
                    action=ModerationActionType.HIDE_REVIEW
                    if review.status == ReviewStatus.HIDDEN
                    else ModerationActionType.FLAG_REVIEW,
                    reason="Thao tác kiểm duyệt minh họa (dữ liệu demo).",
                )
            )
    db.flush()


def run_seed(db: Session) -> dict[str, int | str]:
    rng = random.Random(20261212)
    clear_database(db)
    users = seed_users(db, rng)
    areas = seed_areas(db)
    restaurants = seed_restaurants(db, areas)
    reviews = seed_reviews(db, rng, users, restaurants)
    seed_favorites(db, rng, users, restaurants)
    tours = seed_tours(db, rng, users, areas, restaurants)
    seed_moderation(db, users, reviews)
    db.commit()
    return {
        "areas": len(areas),
        "restaurants": len(restaurants),
        "users": len(users),
        "reviews": len(reviews),
        "tours": tours,
        "demoPassword": DEMO_PASSWORD,
    }
