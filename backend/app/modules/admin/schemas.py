"""Request models for /admin/* — port of src/modules/admin/admin-schemas.ts @ 33cca9a (zod constraints mirrored)."""

import base64
import binascii
import re
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, Field, StringConstraints, field_validator, model_validator

from app.core.schema import ApiModel
from app.models import PriceRange, RestaurantType, ReviewStatus, UserRole

from .content_schemas import ReviewFilter, SourceFilter

_DATA_URL = re.compile(r"^data:image/(jpeg|jpg|png|webp);base64,", re.IGNORECASE)
# zod `.cuid()` is /^c[^\s-]{8,}$/i; widened to any leading letter so cuid2 ids made by this backend pass too.
_CUID = re.compile(r"^[a-z][^\s-]{8,}$", re.IGNORECASE)


def _empty_to_none(value: str | None) -> str | None:
    return None if value == "" else value


def _optional_text(max_length: int) -> Any:
    """zod `optionalText(max)`: trim, max length, "" → undefined."""
    return Annotated[
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=max_length)] | None,
        AfterValidator(_empty_to_none),
    ]


def _check_image_source(value: str | None) -> str | None:
    if not value:
        return value
    if value.startswith(("/", "https://", "http://")):
        return value
    match = _DATA_URL.match(value)
    if match:
        try:
            base64.b64decode(value[match.end() :], validate=True)
        except (binascii.Error, ValueError):
            raise ValueError("Image must be an uploaded image, a public path, or an http(s) URL.") from None
        return value
    raise ValueError("Image must be an uploaded image, a public path, or an http(s) URL.")


OptionalImageSource = Annotated[_optional_text(1_500_000), AfterValidator(_check_image_source)]
Text120 = _optional_text(120)
Text180 = _optional_text(180)
Text220 = _optional_text(220)
Text500 = _optional_text(500)
Text600 = _optional_text(600)
Text800 = _optional_text(800)
Tag = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Price = Annotated[int, Field(ge=0, le=10_000_000)]
Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]
MealMinutes = Annotated[int, Field(ge=15, le=180)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]


class _NoNulls(ApiModel):
    """zod `.optional()` accepts a missing key but rejects an explicit null."""

    @model_validator(mode="before")
    @classmethod
    def _reject_nulls(cls, data: Any) -> Any:
        if isinstance(data, dict):
            nulls = [key for key, value in data.items() if value is None]
            if nulls:
                raise ValueError(f"Field '{nulls[0]}' must not be null.")
        return data


class AdminMenuItemInput(_NoNulls):
    name: Name
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    price: Price
    is_vegetarian: bool = False
    is_spicy: bool = False
    allergens: Annotated[list[Tag], Field(max_length=8)] = Field(default_factory=list)

    @field_validator("description")
    @classmethod
    def _default_description(cls, value: str | None) -> str:
        return value or "Admin-created demo menu item."


class AdminListQuery(ApiModel):
    q: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] = ""
    page: Annotated[int, Field(ge=1)] = 1
    limit: Annotated[int, Field(ge=1, le=50)] = 12
    # Restaurants only (content admin, 2026-12-23): filter by area id and by active status.
    area_id: str | None = None
    active: bool | None = None
    # Restaurants only (2026-12-24): review queue and import source, see content_schemas.ListFilter.
    review: ReviewFilter | None = None
    source: SourceFilter | None = None


class AdminReviewListQuery(AdminListQuery):
    status: ReviewStatus | None = None


Tags = Annotated[list[Tag], Field(max_length=12)]
MenuItems = Annotated[list[AdminMenuItemInput], Field(min_length=1, max_length=12)]


class AdminCreateRestaurantInput(_NoNulls):
    area_id: str
    name: Name
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=600)]
    cultural_story: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=800)] = (
        "Demo cultural story for presentation."
    )
    eating_tips: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=500)] = (
        "Arrive outside peak hours and confirm prices before ordering."
    )
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=220)]
    image_url: OptionalImageSource = None
    image_alt: Text180 = None
    tags: Tags | None = None
    menu_items: MenuItems | None = None
    latitude: Latitude
    longitude: Longitude
    type: RestaurantType
    price_range: PriceRange
    average_meal_minutes: MealMinutes = 45
    min_price: Price
    max_price: Price
    is_vegetarian_friendly: bool = False
    is_spicy: bool = False
    is_active: bool = True
    has_price_info: bool = True
    phone: Text120 = None

    @field_validator("area_id")
    @classmethod
    def _cuid(cls, value: str) -> str:
        if not _CUID.match(value):
            raise ValueError("Invalid cuid")
        return value


class AdminUpdateRestaurantInput(_NoNulls):
    name: Text120 = None
    description: Text600 = None
    cultural_story: Text800 = None
    eating_tips: Text500 = None
    address: Text220 = None
    image_url: OptionalImageSource = None
    image_alt: Text180 = None
    tags: Tags | None = None
    menu_items: MenuItems | None = None
    latitude: Latitude | None = None
    longitude: Longitude | None = None
    type: RestaurantType | None = None
    price_range: PriceRange | None = None
    average_meal_minutes: MealMinutes | None = None
    min_price: Price | None = None
    max_price: Price | None = None
    is_vegetarian_friendly: bool | None = None
    is_spicy: bool | None = None
    is_active: bool | None = None
    # Content admin (2026-12-23). `phone: ""` clears the phone number.
    area_id: str | None = None
    has_price_info: bool | None = None
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None

    @model_validator(mode="after")
    def _at_least_one(self) -> "AdminUpdateRestaurantInput":  # noqa: N804
        if not self.model_fields_set:
            raise ValueError("At least one field is required.")
        return self


class AdminUpdateUserInput(_NoNulls):
    role: UserRole | None = None
    is_locked: bool | None = None

    @model_validator(mode="after")
    def _at_least_one(self) -> "AdminUpdateUserInput":  # noqa: N804
        if not self.model_fields_set:
            raise ValueError("At least one field is required.")
        return self


class AdminModerateReviewInput(ApiModel):
    status: Literal["PUBLISHED", "HIDDEN", "FLAGGED"]
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=300)]
