"""Pure selection rules for the home dashboard (port of src/modules/home/home-selectors.ts @ 33cca9a). No I/O."""

from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from app.modules.catalog import vi_sort_key

# Tags that describe "what to eat here" rather than drinks or desserts.
LOCAL_FOOD_TAGS = ("local-food", "street-food", "seafood", "noodle", "breakfast")

# QUANG_TRI_BOUNDS (src/config/geo.ts): the province after the 2025 merger.
QUANG_TRI_BOUNDS = {"minLat": 16.0, "maxLat": 18.2, "minLng": 105.6, "maxLng": 107.6}

Place = Mapping[str, Any]


def filter_visible(items: Iterable[Place], show_demo: bool) -> list[Any]:
    return list(items) if show_demo else [item for item in items if not item["isDemo"]]


def _by_rating(place: Place) -> tuple:
    return (-place["ratingAverage"], -place["ratingCount"], vi_sort_key(place["name"]))


def select_featured(places: Sequence[Place], limit: int = 5) -> list[Any]:
    return sorted(places, key=_by_rating)[:limit]


def select_food_picks(places: Sequence[Place], exclude_ids: Iterable[str], limit: int = 6) -> list[Any]:
    excluded = set(exclude_ids)
    local_food = set(LOCAL_FOOD_TAGS)
    picks = [
        place
        for place in places
        if place["id"] not in excluded and any(tag["name"] in local_food for tag in place["tags"])
    ]
    return sorted(picks, key=_by_rating)[:limit]


def count_by_area(places: Iterable[Place]) -> Counter[str]:
    return Counter(place["area"]["slug"] for place in places)


def is_inside_province(latitude: float, longitude: float) -> bool:
    bounds = QUANG_TRI_BOUNDS
    return bounds["minLat"] <= latitude <= bounds["maxLat"] and bounds["minLng"] <= longitude <= bounds["maxLng"]
