"""recommendationRequestSchema (src/modules/recommendations/recommendation-schemas.ts @ 33cca9a)."""

import re
from datetime import UTC, datetime
from typing import Annotated, Any

from pydantic import BeforeValidator, Field, StringConstraints

from app.core.schema import ApiModel
from app.models import MealType, TransportMode

from .opening_hours import VIETNAM_TZ

_DATE_ONLY = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def coerce_date(value: Any) -> Any:
    """`z.coerce.date()`: an ISO string or epoch milliseconds, always returned as an aware datetime.

    Like `new Date(...)` in JavaScript: a date-only string is UTC midnight; a date-time without offset is local time,
    which for this app (and the TS servers) is Vietnam time.
    """
    if isinstance(value, bool):
        raise ValueError("Invalid date.")
    if isinstance(value, int | float):
        return datetime.fromtimestamp(value / 1000, tz=UTC)
    if isinstance(value, str):
        text = value.strip()
        if _DATE_ONLY.match(text):
            return datetime.fromisoformat(text).replace(tzinfo=UTC)
        try:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValueError("Invalid date.") from exc
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=VIETNAM_TZ)
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    raise ValueError("Invalid date.")


CoercedDate = Annotated[datetime, BeforeValidator(coerce_date)]
Int = Annotated[int, Field(strict=True)]
Bool = Annotated[bool, Field(strict=True)]
TrimmedTag = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]

DEFAULT_MEAL_TYPES = [MealType.BREAKFAST, MealType.LUNCH, MealType.SNACK, MealType.DINNER]


class RecommendationRequest(ApiModel):
    area_id: str | None = None
    area_slug: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] | None = None
    start_address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)] = (
        "Demo start point"
    )
    start_latitude: Annotated[float, Field(strict=True, ge=-90, le=90, allow_inf_nan=False)]
    start_longitude: Annotated[float, Field(strict=True, ge=-180, le=180, allow_inf_nan=False)]
    start_at: CoercedDate
    duration_hours: Annotated[int, Field(strict=True, ge=2, le=16)] = 10
    number_of_days: Annotated[int, Field(strict=True, ge=1, le=3)] = 1
    budget: Annotated[int, Field(strict=True, ge=20_000, le=20_000_000)]
    number_of_people: Annotated[int, Field(strict=True, ge=1, le=20)] = 1
    transport_mode: TransportMode = TransportMode.MOTORBIKE
    preferences: list[TrimmedTag] = Field(default_factory=list)
    vegetarian: Bool = False
    allergies: list[TrimmedTag] = Field(default_factory=list)
    desired_stops: Annotated[int, Field(strict=True, ge=1, le=8)] = 4
    max_distance_km: Annotated[float, Field(strict=True, ge=0.5, le=80, allow_inf_nan=False)] = 15
    meal_types: Annotated[list[MealType], Field(min_length=1, max_length=8)] = Field(
        default_factory=lambda: list(DEFAULT_MEAL_TYPES)
    )
