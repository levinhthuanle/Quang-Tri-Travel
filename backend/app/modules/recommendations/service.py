"""Recommendation data + request handling. Port of recommendation-data.ts and the generate routes @ 33cca9a."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.models import Area, MenuCategory, Place, Restaurant, TransportMode

from .domain import PlaceCandidate, RecommendationCandidate, RecommendationInput
from .engine import ENGINE_NAME, generate_recommendation
from .schemas import RecommendationRequest

CANDIDATE_LIMIT = 120


def _json_string_array(value: Any) -> list[str]:
    return [item for item in value if isinstance(item, str)] if isinstance(value, list) else []


def _to_candidate(record: Restaurant) -> RecommendationCandidate:
    allergens: dict[str, None] = {}  # insertion-ordered set, like the TS Set
    for category in record.menu_categories:
        for item in category.items:
            for allergen in _json_string_array(item.allergens):
                allergens.setdefault(allergen.lower(), None)

    return {
        "id": record.id,
        "name": record.name,
        "slug": record.slug,
        "areaId": record.area_id,
        "latitude": record.latitude,
        "longitude": record.longitude,
        "type": record.type.value,
        "priceRange": record.price_range.value,
        "minPrice": record.min_price,
        "maxPrice": record.max_price,
        "ratingAverage": record.rating_average,
        "ratingCount": record.rating_count,
        "hasPriceInfo": record.has_price_info,
        "averageMealMinutes": record.average_meal_minutes,
        "isVegetarianFriendly": record.is_vegetarian_friendly,
        "isSpicy": record.is_spicy,
        "tags": [tag.name for tag in record.tags],
        "allergens": list(allergens),
        "openingHours": [
            {
                "dayOfWeek": hour.day_of_week,
                "openTime": hour.open_time,
                "closeTime": hour.close_time,
                "breakStart": hour.break_start,
                "breakEnd": hour.break_end,
                "isClosed": hour.is_closed,
            }
            for hour in record.opening_hours
        ],
    }


def list_recommendation_candidates(
    db: Session, *, area_id: str | None = None, area_slug: str | None = None
) -> list[RecommendationCandidate]:
    query = (
        select(Restaurant)
        # Restaurants without known prices stay eligible: their cost is reported as unknown, not budgeted.
        .where(Restaurant.is_active.is_(True), Restaurant.deleted_at.is_(None))
        .options(
            selectinload(Restaurant.tags),
            selectinload(Restaurant.opening_hours),
            selectinload(Restaurant.menu_categories).selectinload(MenuCategory.items),
        )
        .limit(CANDIDATE_LIMIT)
    )
    if area_id:
        query = query.where(Restaurant.area_id == area_id)
    if area_slug:
        query = query.where(Restaurant.area.has(Area.slug == area_slug))
    return [_to_candidate(record) for record in db.scalars(query)]


def place_candidate(record: Place) -> PlaceCandidate:
    images = sorted(record.images, key=lambda image: image.sort_order)[:1]
    return {
        "id": record.id,
        "slug": record.slug,
        "nameVi": record.name_vi,
        "nameEn": record.name_en,
        "areaId": record.area_id,
        "address": record.address,
        "latitude": record.latitude,
        "longitude": record.longitude,
        "image": {"url": images[0].url, "alt": images[0].alt} if images else None,
    }


def list_place_candidates(db: Session) -> list[PlaceCandidate]:
    """Active tourist places with coordinates, in any area: the engine keeps those within reach of the start."""
    query = (
        select(Place)
        .where(Place.is_active.is_(True), Place.latitude.is_not(None), Place.longitude.is_not(None))
        .options(selectinload(Place.images))
        .order_by(Place.sort_order.asc(), Place.slug.asc())
    )
    if not get_settings().demo_data_visible:
        query = query.where(Place.is_demo.is_(False))
    return [place_candidate(record) for record in db.scalars(query)]


def engine_transport_mode(mode: TransportMode | str) -> str:
    """The engine has no public-transit speed: PUBLIC_TRANSIT is estimated as MOTORBIKE (as in the TS)."""
    value = str(mode)
    return TransportMode.MOTORBIKE.value if value == TransportMode.PUBLIC_TRANSIT.value else value


def recommendation_input(body: RecommendationRequest) -> RecommendationInput:
    return RecommendationInput(
        start={"latitude": body.start_latitude, "longitude": body.start_longitude},
        start_at=body.start_at,
        budget=body.budget,
        number_of_people=body.number_of_people,
        transport_mode=engine_transport_mode(body.transport_mode),
        preferences=list(body.preferences),
        vegetarian=body.vegetarian,
        allergies=list(body.allergies),
        desired_stops=body.desired_stops,
        max_distance_km=body.max_distance_km,
        meal_types=[str(meal) for meal in body.meal_types],
    )


def generate_for_request(db: Session, body: RecommendationRequest) -> dict[str, Any]:
    """Body of POST /recommendations/generate and POST /food-tours/generate:
    `{ engine, stops, summary, warnings, warningCodes }`."""
    candidates = list_recommendation_candidates(db, area_id=body.area_id, area_slug=body.area_slug)
    places = list_place_candidates(db)
    return {"engine": ENGINE_NAME, **generate_recommendation(recommendation_input(body), candidates, places)}
