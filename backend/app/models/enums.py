import enum

from sqlalchemy import Enum as SAEnum


class UserRole(enum.StrEnum):
    USER = "USER"
    PARTNER = "PARTNER"
    MODERATOR = "MODERATOR"
    ADMIN = "ADMIN"


class Locale(enum.StrEnum):
    vi = "vi"
    en = "en"


class AuthProvider(enum.StrEnum):
    GOOGLE = "GOOGLE"
    ZALO = "ZALO"


class PriceRange(enum.StrEnum):
    BUDGET = "BUDGET"
    MODERATE = "MODERATE"
    PREMIUM = "PREMIUM"


class TransportMode(enum.StrEnum):
    WALKING = "WALKING"
    BICYCLE = "BICYCLE"
    MOTORBIKE = "MOTORBIKE"
    CAR = "CAR"
    PUBLIC_TRANSIT = "PUBLIC_TRANSIT"


class RestaurantType(enum.StrEnum):
    STREET_FOOD = "STREET_FOOD"
    LOCAL_EATERY = "LOCAL_EATERY"
    RESTAURANT = "RESTAURANT"
    CAFE = "CAFE"
    MARKET_STALL = "MARKET_STALL"
    DESSERT_SHOP = "DESSERT_SHOP"


class MealType(enum.StrEnum):
    BREAKFAST = "BREAKFAST"
    LUNCH = "LUNCH"
    SNACK = "SNACK"
    DINNER = "DINNER"
    COFFEE = "COFFEE"
    NIGHT = "NIGHT"


class ReviewStatus(enum.StrEnum):
    PENDING = "PENDING"
    PUBLISHED = "PUBLISHED"
    HIDDEN = "HIDDEN"
    FLAGGED = "FLAGGED"


class TourStatus(enum.StrEnum):
    DRAFT = "DRAFT"
    SAVED = "SAVED"
    COMPLETED = "COMPLETED"
    ARCHIVED = "ARCHIVED"


class ModerationActionType(enum.StrEnum):
    PUBLISH_REVIEW = "PUBLISH_REVIEW"
    HIDE_REVIEW = "HIDE_REVIEW"
    FLAG_REVIEW = "FLAG_REVIEW"
    RESTORE_REVIEW = "RESTORE_REVIEW"


def pg_enum(enum_cls: type[enum.Enum]) -> SAEnum:
    """Native Postgres enum type named like the Python class (as Prisma created it)."""
    return SAEnum(enum_cls, name=enum_cls.__name__, create_type=False, values_callable=lambda e: [m.value for m in e])
