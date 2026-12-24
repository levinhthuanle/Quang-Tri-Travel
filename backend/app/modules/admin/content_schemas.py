"""Request models for the admin content area: places, stays, areas and record images (2026-12-23).

PATCH bodies are partial: only the keys present are written (`model_fields_set`). Nullable fields accept `null` to
clear the value (e.g. coordinates, subtitle, opening hours).
"""

from typing import Annotated, ClassVar, Literal

from pydantic import Field, StringConstraints, field_validator, model_validator

from app.core.schema import ApiModel


def _text(max_length: int, min_length: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


Name = _text(200, 2)
ShortText = _text(300)
LongText = _text(20_000)
Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]
Phone = _text(40, 3)
StayService = Literal["lodging", "dining"]

# Resources whose images the admin manages (path segment -> model config in content.py).
ImageResource = Literal["places", "stays", "restaurants"]


# Review filters (2026-12-24): `review=needs_review` -> flags contain "needs_review"; `source=wikipedia` -> flags
# contain "source:wikipedia" (importers tag every row with its source).
ReviewFilter = Literal["needs_review"]
SourceFilter = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[a-z0-9_.-]{1,40}$")]


class ListFilter(ApiModel):
    """The filters shared by the admin lists and by bulk actions with `allMatching`."""

    q: _text(100) = ""
    area_id: str | None = None
    active: bool | None = None
    review: ReviewFilter | None = None
    source: SourceFilter | None = None


class ContentListQuery(ListFilter):
    page: Annotated[int, Field(ge=1)] = 1
    limit: Annotated[int, Field(ge=1, le=100)] = 20


BULK_MAX_IDS = 500
BULK_MAX_MATCHING = 2000
BulkAction = Literal["publish", "hide", "approve"]
RecordId = Annotated[str, StringConstraints(min_length=1, max_length=64)]


class AdminBulkInput(ListFilter):
    """`POST /api/admin/{places|restaurants|stays}/bulk`: either `ids` (at most 500) or `allMatching: true` together
    with the list filters (q, areaId, active, review, source; at most 2000 matching records)."""

    action: BulkAction
    ids: Annotated[list[RecordId], Field(max_length=BULK_MAX_IDS)] | None = None
    all_matching: bool = False

    @model_validator(mode="after")
    def _target(self):  # noqa: N804
        if self.all_matching == bool(self.ids):
            raise ValueError("Give either a non-empty `ids` list or `allMatching: true`.")
        return self


class _Partial(ApiModel):
    _required: ClassVar[tuple[str, ...]] = ()

    @model_validator(mode="after")
    def _check(self):  # noqa: N804
        if not self.model_fields_set:
            raise ValueError("At least one field is required.")
        nulls = [name for name in self._required if name in self.model_fields_set and getattr(self, name) is None]
        if nulls:
            raise ValueError(f"Field '{nulls[0]}' must not be null.")
        return self


class _Coordinates(ApiModel):
    latitude: Latitude | None = None
    longitude: Longitude | None = None

    @model_validator(mode="after")
    def _pair(self):  # noqa: N804
        given = {"latitude", "longitude"} & self.model_fields_set
        if given and len(given) == 1 or (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude and longitude must be set (or cleared) together.")
        return self


class PlaceFields(_Coordinates):
    area_id: str | None = None
    name_vi: Name | None = None
    name_en: _text(200) | None = None
    subtitle_vi: ShortText | None = None
    description_vi: LongText | None = None
    address: ShortText | None = None
    code: _text(40) | None = None
    opening_hours_vi: _text(300) | None = None
    ticket_price_vi: _text(300) | None = None
    sort_order: Annotated[int, Field(ge=0, le=100_000)] | None = None
    is_active: bool | None = None


class AdminCreatePlaceInput(PlaceFields):
    area_id: str
    name_vi: Name


class AdminUpdatePlaceInput(PlaceFields, _Partial):
    _required: ClassVar[tuple[str, ...]] = (
        "area_id",
        "name_vi",
        "description_vi",
        "address",
        "sort_order",
        "is_active",
    )


class StayFields(_Coordinates):
    area_id: str | None = None
    name: Name | None = None
    address: ShortText | None = None
    phones: Annotated[list[Phone], Field(max_length=6)] | None = None
    services: Annotated[list[StayService], Field(min_length=1, max_length=4)] | None = None
    is_active: bool | None = None

    @field_validator("services")
    @classmethod
    def _unique(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else list(dict.fromkeys(value))


class AdminCreateStayInput(StayFields):
    area_id: str
    name: Name


class AdminUpdateStayInput(StayFields, _Partial):
    _required: ClassVar[tuple[str, ...]] = ("area_id", "name", "address", "phones", "services", "is_active")


class AdminUpdateAreaInput(_Partial):
    """Areas: text only (names, summaries, descriptions, cover alt/credit)."""

    _required: ClassVar[tuple[str, ...]] = ("name_vi", "summary_vi", "cover_image_alt")

    name_vi: Name | None = None
    name_en: _text(200) | None = None
    summary_vi: _text(600, 3) | None = None
    summary_en: _text(600) | None = None
    description_vi: LongText | None = None
    description_en: LongText | None = None
    cover_image_alt: _text(300, 2) | None = None
    cover_image_credit: _text(300) | None = None


ImageKind = Literal["photo", "menu"]


class AdminUpdateImageInput(_Partial):
    _required: ClassVar[tuple[str, ...]] = ("alt", "kind")

    alt: _text(300, 1) | None = None
    kind: ImageKind | None = None  # restaurants only


class AdminReorderImagesInput(ApiModel):
    ids: Annotated[list[str], Field(min_length=1, max_length=500)]
