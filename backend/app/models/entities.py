from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Any

from cuid2 import cuid_wrapper
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.models.enums import (
    AuthProvider,
    Locale,
    MealType,
    ModerationActionType,
    PriceRange,
    RestaurantType,
    ReviewStatus,
    TourStatus,
    TransportMode,
    UserRole,
    pg_enum,
)

_cuid = cuid_wrapper()


def new_id() -> str:
    return _cuid()


def utcnow() -> datetime:
    """Naive UTC timestamp, matching Prisma's `timestamp(3) without time zone` columns."""
    return datetime.now(UTC).replace(tzinfo=None)


class User(Base):
    __tablename__ = "User"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    email: Mapped[str | None] = mapped_column(Text, unique=True)
    password_hash: Mapped[str | None] = mapped_column("passwordHash", Text)
    full_name: Mapped[str] = mapped_column("fullName", Text)
    avatar_url: Mapped[str | None] = mapped_column("avatarUrl", Text)
    role: Mapped[UserRole] = mapped_column(pg_enum(UserRole), default=UserRole.USER)
    preferred_locale: Mapped[Locale] = mapped_column("preferredLocale", pg_enum(Locale), default=Locale.vi)
    is_guest: Mapped[bool] = mapped_column("isGuest", Boolean, default=False)
    is_locked: Mapped[bool] = mapped_column("isLocked", Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column("deletedAt", DateTime)

    preference: Mapped[UserPreference | None] = relationship(
        back_populates="user", cascade="all, delete-orphan", uselist=False
    )
    auth_accounts: Mapped[list[AuthAccount]] = relationship(back_populates="user", cascade="all, delete-orphan")
    reviews: Mapped[list[Review]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    favorites: Mapped[list[Favorite]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    food_tours: Mapped[list[FoodTour]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class UserPreference(Base):
    __tablename__ = "UserPreference"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"), unique=True)
    spicy_level: Mapped[int] = mapped_column("spicyLevel", Integer, default=2)
    vegetarian: Mapped[bool] = mapped_column(Boolean, default=False)
    preferred_price_range: Mapped[PriceRange] = mapped_column(
        "preferredPriceRange", pg_enum(PriceRange), default=PriceRange.MODERATE
    )
    preferred_transport: Mapped[TransportMode] = mapped_column(
        "preferredTransport", pg_enum(TransportMode), default=TransportMode.MOTORBIKE
    )
    cuisines: Mapped[Any] = mapped_column(JSONB, default=list)
    allergies: Mapped[Any] = mapped_column(JSONB, default=list)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    user: Mapped[User] = relationship(back_populates="preference")


class AuthAccount(Base):
    __tablename__ = "AuthAccount"
    __table_args__ = (
        UniqueConstraint("provider", "providerAccountId"),
        UniqueConstraint("userId", "provider"),
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"))
    provider: Mapped[AuthProvider] = mapped_column(pg_enum(AuthProvider))
    provider_account_id: Mapped[str] = mapped_column("providerAccountId", Text)
    email: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    last_used_at: Mapped[datetime] = mapped_column("lastUsedAt", DateTime, default=utcnow)

    user: Mapped[User] = relationship(back_populates="auth_accounts")


class Area(Base):
    __tablename__ = "Area"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    slug: Mapped[str] = mapped_column(Text, unique=True)
    name_vi: Mapped[str] = mapped_column("nameVi", Text)
    name_en: Mapped[str | None] = mapped_column("nameEn", Text)
    summary_vi: Mapped[str] = mapped_column("summaryVi", Text)
    summary_en: Mapped[str | None] = mapped_column("summaryEn", Text)
    description_vi: Mapped[str | None] = mapped_column("descriptionVi", Text)
    description_en: Mapped[str | None] = mapped_column("descriptionEn", Text)
    cover_image_url: Mapped[str] = mapped_column("coverImageUrl", Text)
    cover_image_alt: Mapped[str] = mapped_column("coverImageAlt", Text)
    cover_image_credit: Mapped[str | None] = mapped_column("coverImageCredit", Text)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, default=0)
    is_active: Mapped[bool] = mapped_column("isActive", Boolean, default=True)
    is_featured: Mapped[bool] = mapped_column("isFeatured", Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    restaurants: Mapped[list[Restaurant]] = relationship(back_populates="area")


class Restaurant(Base):
    __tablename__ = "Restaurant"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    area_id: Mapped[str] = mapped_column("areaId", Text, ForeignKey("Area.id", ondelete="RESTRICT"))
    name: Mapped[str] = mapped_column(Text)
    slug: Mapped[str] = mapped_column(Text, unique=True)
    description: Mapped[str] = mapped_column(Text)
    cultural_story: Mapped[str] = mapped_column("culturalStory", Text)
    eating_tips: Mapped[str] = mapped_column("eatingTips", Text)
    address: Mapped[str] = mapped_column(Text)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    type: Mapped[RestaurantType] = mapped_column(pg_enum(RestaurantType))
    price_range: Mapped[PriceRange] = mapped_column("priceRange", pg_enum(PriceRange))
    average_meal_minutes: Mapped[int] = mapped_column("averageMealMinutes", Integer)
    rating_average: Mapped[float] = mapped_column("ratingAverage", Float, default=0)
    rating_count: Mapped[int] = mapped_column("ratingCount", Integer, default=0)
    min_price: Mapped[int] = mapped_column("minPrice", Integer)
    max_price: Mapped[int] = mapped_column("maxPrice", Integer)
    is_vegetarian_friendly: Mapped[bool] = mapped_column("isVegetarianFriendly", Boolean, default=False)
    is_spicy: Mapped[bool] = mapped_column("isSpicy", Boolean, default=False)
    is_active: Mapped[bool] = mapped_column("isActive", Boolean, default=True)
    is_demo: Mapped[bool] = mapped_column("isDemo", Boolean, default=False)
    # Real catalog data (data_clean import, 2026-12-22): phone, whether prices are known, and the stay it belongs to.
    phone: Mapped[str | None] = mapped_column(Text)
    has_price_info: Mapped[bool] = mapped_column("hasPriceInfo", Boolean, default=True, server_default="true")
    stay_id: Mapped[str | None] = mapped_column("stayId", Text, ForeignKey("Stay.id", ondelete="SET NULL"))
    # Provenance (migration 0008): source URLs / dataset ids, and flags such as "needs_review", "source:overture".
    sources: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"))
    flags: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"))
    # Admin edits (migration 0005): camelCase names of fields an admin changed (+ "images"); the catalog importer
    # never overwrites them.
    edited_fields: Mapped[list[str]] = mapped_column(
        "editedFields", JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    edited_at: Mapped[datetime | None] = mapped_column("editedAt", DateTime)
    edited_by_id: Mapped[str | None] = mapped_column("editedById", Text, ForeignKey("User.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column("deletedAt", DateTime)

    area: Mapped[Area] = relationship(back_populates="restaurants")
    images: Mapped[list[RestaurantImage]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan", order_by="RestaurantImage.sort_order"
    )
    tags: Mapped[list[RestaurantTag]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan", order_by="RestaurantTag.name"
    )
    opening_hours: Mapped[list[OpeningHour]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan", order_by="OpeningHour.day_of_week"
    )
    menu_categories: Mapped[list[MenuCategory]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan", order_by="MenuCategory.sort_order"
    )
    reviews: Mapped[list[Review]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan", passive_deletes=True
    )
    favorites: Mapped[list[Favorite]] = relationship(
        back_populates="restaurant", cascade="all, delete-orphan", passive_deletes=True
    )
    tour_stops: Mapped[list[FoodTourStop]] = relationship(back_populates="restaurant")


class RestaurantImage(Base):
    __tablename__ = "RestaurantImage"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    restaurant_id: Mapped[str] = mapped_column("restaurantId", Text, ForeignKey("Restaurant.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(Text)
    alt: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, default=0)
    # "photo" (the place itself) or "menu" (a photographed menu page).
    kind: Mapped[str] = mapped_column(Text, default="photo", server_default="photo")
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    restaurant: Mapped[Restaurant] = relationship(back_populates="images")


class RestaurantTag(Base):
    __tablename__ = "RestaurantTag"
    __table_args__ = (UniqueConstraint("restaurantId", "name"),)

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    restaurant_id: Mapped[str] = mapped_column("restaurantId", Text, ForeignKey("Restaurant.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    restaurant: Mapped[Restaurant] = relationship(back_populates="tags")


class OpeningHour(Base):
    __tablename__ = "OpeningHour"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    restaurant_id: Mapped[str] = mapped_column("restaurantId", Text, ForeignKey("Restaurant.id", ondelete="CASCADE"))
    day_of_week: Mapped[int] = mapped_column("dayOfWeek", Integer)
    open_time: Mapped[str] = mapped_column("openTime", Text)
    close_time: Mapped[str] = mapped_column("closeTime", Text)
    break_start: Mapped[str | None] = mapped_column("breakStart", Text)
    break_end: Mapped[str | None] = mapped_column("breakEnd", Text)
    is_closed: Mapped[bool] = mapped_column("isClosed", Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    restaurant: Mapped[Restaurant] = relationship(back_populates="opening_hours")


class MenuCategory(Base):
    __tablename__ = "MenuCategory"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    restaurant_id: Mapped[str] = mapped_column("restaurantId", Text, ForeignKey("Restaurant.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, default=0)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    restaurant: Mapped[Restaurant] = relationship(back_populates="menu_categories")
    items: Mapped[list[MenuItem]] = relationship(
        back_populates="category", cascade="all, delete-orphan", order_by="MenuItem.price"
    )


class MenuItem(Base):
    __tablename__ = "MenuItem"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    menu_category_id: Mapped[str] = mapped_column(
        "menuCategoryId", Text, ForeignKey("MenuCategory.id", ondelete="CASCADE")
    )
    name: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    price: Mapped[int] = mapped_column(Integer)
    is_vegetarian: Mapped[bool] = mapped_column("isVegetarian", Boolean, default=False)
    is_spicy: Mapped[bool] = mapped_column("isSpicy", Boolean, default=False)
    allergens: Mapped[Any] = mapped_column(JSONB, default=list)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    category: Mapped[MenuCategory] = relationship(back_populates="items")


class Review(Base):
    __tablename__ = "Review"
    __table_args__ = (UniqueConstraint("userId", "restaurantId"),)

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"))
    restaurant_id: Mapped[str] = mapped_column("restaurantId", Text, ForeignKey("Restaurant.id", ondelete="CASCADE"))
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text)
    status: Mapped[ReviewStatus] = mapped_column(pg_enum(ReviewStatus), default=ReviewStatus.PUBLISHED)
    moderation_reason: Mapped[str | None] = mapped_column("moderationReason", Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column("deletedAt", DateTime)

    user: Mapped[User] = relationship(back_populates="reviews")
    restaurant: Mapped[Restaurant] = relationship(back_populates="reviews")
    images: Mapped[list[ReviewImage]] = relationship(back_populates="review", cascade="all, delete-orphan")
    moderation_actions: Mapped[list[ModerationAction]] = relationship(
        back_populates="review", cascade="all, delete-orphan"
    )


class ReviewImage(Base):
    __tablename__ = "ReviewImage"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    review_id: Mapped[str] = mapped_column("reviewId", Text, ForeignKey("Review.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(Text)
    alt: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    review: Mapped[Review] = relationship(back_populates="images")


class Favorite(Base):
    __tablename__ = "Favorite"

    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"), primary_key=True)
    restaurant_id: Mapped[str] = mapped_column(
        "restaurantId", Text, ForeignKey("Restaurant.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    user: Mapped[User] = relationship(back_populates="favorites")
    restaurant: Mapped[Restaurant] = relationship(back_populates="favorites")


class FoodTour(Base):
    __tablename__ = "FoodTour"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"))
    area_id: Mapped[str | None] = mapped_column("areaId", Text, ForeignKey("Area.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(Text)
    start_address: Mapped[str] = mapped_column("startAddress", Text)
    start_latitude: Mapped[float] = mapped_column("startLatitude", Float)
    start_longitude: Mapped[float] = mapped_column("startLongitude", Float)
    start_at: Mapped[datetime] = mapped_column("startAt", DateTime)
    duration_hours: Mapped[int] = mapped_column("durationHours", Integer)
    number_of_days: Mapped[int] = mapped_column("numberOfDays", Integer)
    number_of_people: Mapped[int] = mapped_column("numberOfPeople", Integer)
    budget: Mapped[int] = mapped_column(Integer)
    transport_mode: Mapped[TransportMode] = mapped_column("transportMode", pg_enum(TransportMode))
    preferences: Mapped[Any] = mapped_column(JSONB)
    total_cost: Mapped[int] = mapped_column("totalCost", Integer)
    total_distance_km: Mapped[float] = mapped_column("totalDistanceKm", Float)
    total_travel_minutes: Mapped[int] = mapped_column("totalTravelMinutes", Integer)
    status: Mapped[TourStatus] = mapped_column(pg_enum(TourStatus), default=TourStatus.SAVED)
    is_demo: Mapped[bool] = mapped_column("isDemo", Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column("deletedAt", DateTime)

    user: Mapped[User] = relationship(back_populates="food_tours")
    area: Mapped[Area | None] = relationship()
    stops: Mapped[list[FoodTourStop]] = relationship(
        back_populates="food_tour", cascade="all, delete-orphan", order_by="FoodTourStop.stop_order"
    )


class FoodTourStop(Base):
    """One stop of a trip: a restaurant (a meal) or a tourist place (sightseeing, `meal_type` None). Exactly one of
    `restaurant_id` / `place_id` is set (CHECK constraint, migration 0003)."""

    __tablename__ = "FoodTourStop"
    __table_args__ = (UniqueConstraint("foodTourId", "stopOrder"),)

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    food_tour_id: Mapped[str] = mapped_column("foodTourId", Text, ForeignKey("FoodTour.id", ondelete="CASCADE"))
    restaurant_id: Mapped[str | None] = mapped_column("restaurantId", Text, ForeignKey("Restaurant.id"))
    place_id: Mapped[str | None] = mapped_column("placeId", Text, ForeignKey("Place.id"))
    stop_order: Mapped[int] = mapped_column("stopOrder", Integer)
    meal_type: Mapped[MealType | None] = mapped_column("mealType", pg_enum(MealType))
    planned_arrival_at: Mapped[datetime] = mapped_column("plannedArrivalAt", DateTime)
    estimated_meal_minutes: Mapped[int] = mapped_column("estimatedMealMinutes", Integer)
    estimated_travel_minutes: Mapped[int] = mapped_column("estimatedTravelMinutes", Integer)
    distance_from_previous_km: Mapped[float] = mapped_column("distanceFromPreviousKm", Float)
    estimated_cost: Mapped[int] = mapped_column("estimatedCost", Integer)
    reason: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    food_tour: Mapped[FoodTour] = relationship(back_populates="stops")
    restaurant: Mapped[Restaurant | None] = relationship(back_populates="tour_stops")
    place: Mapped[Place | None] = relationship()


class ModerationAction(Base):
    __tablename__ = "ModerationAction"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    moderator_id: Mapped[str] = mapped_column("moderatorId", Text, ForeignKey("User.id"))
    review_id: Mapped[str] = mapped_column("reviewId", Text, ForeignKey("Review.id", ondelete="CASCADE"))
    action: Mapped[ModerationActionType] = mapped_column(pg_enum(ModerationActionType))
    reason: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    moderator: Mapped[User] = relationship()
    review: Mapped[Review] = relationship(back_populates="moderation_actions")


class Place(Base):
    """A tourist site (spec 002). Loaded from data_clean/catalog/places.json."""

    __tablename__ = "Place"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    area_id: Mapped[str] = mapped_column("areaId", Text, ForeignKey("Area.id", ondelete="RESTRICT"))
    slug: Mapped[str] = mapped_column(Text, unique=True)
    code: Mapped[str | None] = mapped_column(Text)
    name_vi: Mapped[str] = mapped_column("nameVi", Text)
    name_en: Mapped[str | None] = mapped_column("nameEn", Text)
    subtitle_vi: Mapped[str | None] = mapped_column("subtitleVi", Text)
    description_vi: Mapped[str] = mapped_column("descriptionVi", Text, default="")
    address: Mapped[str] = mapped_column(Text, default="")
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    sources: Mapped[list[str]] = mapped_column(JSONB, default=list)
    flags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    # Optional visitor info (migration 0005), free text, e.g. "7:00–17:00 hằng ngày" / "Miễn phí".
    opening_hours_vi: Mapped[str | None] = mapped_column("openingHoursVi", Text)
    ticket_price_vi: Mapped[str | None] = mapped_column("ticketPriceVi", Text)
    # Admin edits (migration 0005): camelCase names of fields an admin changed (+ "images"); the catalog importer
    # never overwrites them.
    edited_fields: Mapped[list[str]] = mapped_column(
        "editedFields", JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    edited_at: Mapped[datetime | None] = mapped_column("editedAt", DateTime)
    edited_by_id: Mapped[str | None] = mapped_column("editedById", Text, ForeignKey("User.id", ondelete="SET NULL"))
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, default=0)
    is_active: Mapped[bool] = mapped_column("isActive", Boolean, default=True)
    is_demo: Mapped[bool] = mapped_column("isDemo", Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    area: Mapped[Area] = relationship()
    images: Mapped[list[PlaceImage]] = relationship(
        back_populates="place", cascade="all, delete-orphan", order_by="PlaceImage.sort_order"
    )


class PlaceImage(Base):
    __tablename__ = "PlaceImage"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    place_id: Mapped[str] = mapped_column("placeId", Text, ForeignKey("Place.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(Text)
    alt: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, default=0)
    # Attribution for photos taken from elsewhere (e.g. Wikimedia Commons): author, licence, file page.
    credit: Mapped[str | None] = mapped_column(Text)
    license: Mapped[str | None] = mapped_column(Text)
    source_url: Mapped[str | None] = mapped_column("sourceUrl", Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    place: Mapped[Place] = relationship(back_populates="images")


class Stay(Base):
    """Lodging: hotel, homestay, guest house, resort (spec 003). Loaded from data_clean/catalog/hotels.json."""

    __tablename__ = "Stay"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    area_id: Mapped[str] = mapped_column("areaId", Text, ForeignKey("Area.id", ondelete="RESTRICT"))
    slug: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[str] = mapped_column(Text)
    address: Mapped[str] = mapped_column(Text, default="")
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    phones: Mapped[list[str]] = mapped_column(JSONB, default=list)
    services: Mapped[list[str]] = mapped_column(JSONB, default=list)
    sources: Mapped[list[str]] = mapped_column(JSONB, default=list)
    flags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    # Admin edits (migration 0005): camelCase names of fields an admin changed (+ "images"); the catalog importer
    # never overwrites them.
    edited_fields: Mapped[list[str]] = mapped_column(
        "editedFields", JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    edited_at: Mapped[datetime | None] = mapped_column("editedAt", DateTime)
    edited_by_id: Mapped[str | None] = mapped_column("editedById", Text, ForeignKey("User.id", ondelete="SET NULL"))
    is_active: Mapped[bool] = mapped_column("isActive", Boolean, default=True)
    is_demo: Mapped[bool] = mapped_column("isDemo", Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    area: Mapped[Area] = relationship()
    images: Mapped[list[StayImage]] = relationship(
        back_populates="stay", cascade="all, delete-orphan", order_by="StayImage.sort_order"
    )


class StayImage(Base):
    __tablename__ = "StayImage"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    stay_id: Mapped[str] = mapped_column("stayId", Text, ForeignKey("Stay.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(Text)
    alt: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, default=0)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    stay: Mapped[Stay] = relationship(back_populates="images")


class AssistantConversation(Base):
    """A trip-assistant chat (feature 007). Owner = the actor (guest or account). Purged after the retention period."""

    __tablename__ = "AssistantConversation"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(Text, default="")
    locale: Mapped[str] = mapped_column(Text, default="vi")
    provider: Mapped[str] = mapped_column(Text)
    model: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)

    messages: Mapped[list[AssistantMessage]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan", order_by="AssistantMessage.seq"
    )


class AssistantMessage(Base):
    """One Messages-API message, stored exactly as sent/received (`content` blocks, incl. thinking and tool use) so
    the conversation can be replayed append-only. `display` is what the UI shows for that turn (None for internal
    tool-result messages): {"text", "sources"?, "itinerary"?}."""

    __tablename__ = "AssistantMessage"
    __table_args__ = (UniqueConstraint("conversationId", "seq"),)

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    conversation_id: Mapped[str] = mapped_column(
        "conversationId", Text, ForeignKey("AssistantConversation.id", ondelete="CASCADE")
    )
    seq: Mapped[int] = mapped_column(Integer)
    turn: Mapped[int] = mapped_column(Integer)
    role: Mapped[str] = mapped_column(Text)  # "user" | "assistant" (Messages API roles)
    content: Mapped[Any] = mapped_column(JSONB)
    display: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)

    conversation: Mapped[AssistantConversation] = relationship(back_populates="messages")


class AssistantDraft(Base):
    """A trip planned by the assistant's plan_trip tool, validated and computed on the server. `plan` holds what
    itineraries.save_planned_trip needs; `card` is the `itinerary` SSE payload."""

    __tablename__ = "AssistantDraft"

    id: Mapped[str] = mapped_column(Text, primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column("userId", Text, ForeignKey("User.id", ondelete="CASCADE"), index=True)
    conversation_id: Mapped[str | None] = mapped_column(
        "conversationId", Text, ForeignKey("AssistantConversation.id", ondelete="CASCADE"), index=True
    )
    plan: Mapped[Any] = mapped_column(JSONB)
    card: Mapped[Any] = mapped_column(JSONB)
    saved_tour_id: Mapped[str | None] = mapped_column(
        "savedTourId", Text, ForeignKey("FoodTour.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, default=utcnow)


class AssistantUsage(Base):
    """Per-actor daily counters (Vietnam calendar day) for rate limits and spend tracking. Kept when a conversation
    is deleted, so deleting chats does not reset the limit."""

    __tablename__ = "AssistantUsage"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    actor_id: Mapped[str] = mapped_column("actorId", Text, primary_key=True)
    messages: Mapped[int] = mapped_column(Integer, default=0)
    input_tokens: Mapped[int] = mapped_column("inputTokens", Integer, default=0)
    output_tokens: Mapped[int] = mapped_column("outputTokens", Integer, default=0)
    cache_read_tokens: Mapped[int] = mapped_column("cacheReadTokens", Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, default=utcnow, onupdate=utcnow)
