"""SQLAlchemy models mapped 1:1 onto the existing tables (originally created by Prisma).

Table and column names keep Prisma's quoted CamelCase/camelCase so existing data is used as-is.
Timestamps are stored as `timestamp(3)` without time zone, in UTC.
"""

from app.models.entities import (
    Area,
    AuthAccount,
    Favorite,
    FoodTour,
    FoodTourStop,
    MenuCategory,
    MenuItem,
    ModerationAction,
    OpeningHour,
    Restaurant,
    RestaurantImage,
    RestaurantTag,
    Review,
    ReviewImage,
    User,
    UserPreference,
)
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
)

__all__ = [
    "Area",
    "AuthAccount",
    "AuthProvider",
    "Favorite",
    "FoodTour",
    "FoodTourStop",
    "Locale",
    "MealType",
    "MenuCategory",
    "MenuItem",
    "ModerationAction",
    "ModerationActionType",
    "OpeningHour",
    "PriceRange",
    "Restaurant",
    "RestaurantImage",
    "RestaurantTag",
    "RestaurantType",
    "Review",
    "ReviewImage",
    "ReviewStatus",
    "TourStatus",
    "TransportMode",
    "User",
    "UserPreference",
    "UserRole",
]
