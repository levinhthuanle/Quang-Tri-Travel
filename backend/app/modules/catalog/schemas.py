"""Query schemas (port of src/modules/catalog/restaurant-schemas.ts @ 33cca9a)."""

import re
from typing import Any

from pydantic import Field, field_validator

from app.core.schema import ApiModel
from app.models import PriceRange, RestaurantType, ReviewStatus

_AREA_SLUG = re.compile(r"^[a-z0-9-]*$")


def _empty_to_none(value: Any) -> Any:
    return None if value == "" else value


class RestaurantListQuery(ApiModel):
    q: str = Field(default="", max_length=100)
    # Area slug, e.g. "phong-nha-ke-bang". "" = all areas. A malformed slug is ignored (zod `.catch("")`).
    area: str = ""
    type: RestaurantType | None = None
    price_range: PriceRange | None = None
    vegetarian: bool | None = None
    spicy: bool | None = None
    min_rating: float | None = Field(default=None, ge=0, le=5)
    page: int = Field(default=1, ge=1)
    limit: int = Field(default=12, ge=1, le=48)

    @field_validator("q", mode="before")
    @classmethod
    def _trim_q(cls, value: Any) -> Any:
        if value is None:
            return ""
        return value.strip() if isinstance(value, str) else value

    @field_validator("area", mode="before")
    @classmethod
    def _catch_area(cls, value: Any) -> str:
        if not isinstance(value, str):
            return ""
        value = value.strip()
        return value if len(value) <= 80 and _AREA_SLUG.match(value) else ""

    @field_validator("type", "price_range", "min_rating", mode="before")
    @classmethod
    def _optional(cls, value: Any) -> Any:
        return _empty_to_none(value)

    @field_validator("vegetarian", "spicy", mode="before")
    @classmethod
    def _boolean_query(cls, value: Any) -> bool | None:
        # Any value other than "true" means false; "" / missing means "no filter".
        if value is None or value == "":
            return None
        if isinstance(value, bool):
            return value
        return value == "true"

    @field_validator("page", mode="before")
    @classmethod
    def _default_page(cls, value: Any) -> Any:
        return 1 if value in (None, "") else value

    @field_validator("limit", mode="before")
    @classmethod
    def _default_limit(cls, value: Any) -> Any:
        return 12 if value in (None, "") else value


class ReviewListQuery(ApiModel):
    page: int = Field(default=1, ge=1)
    limit: int = Field(default=10, ge=1, le=50)
    status: ReviewStatus = ReviewStatus.PUBLISHED


class MapQuery(ApiModel):
    limit: int = Field(default=80, ge=1, le=200)
