"""Home dashboard data (port of src/modules/home/home-service.ts @ 33cca9a).

Locale-agnostic: areas keep their bilingual fields; the daily hero pick and the map projection are done by the frontend.
"""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import Session as AuthSession
from app.models import User
from app.modules.areas import list_active_areas
from app.modules.catalog import list_catalog_restaurants
from app.modules.favorites import count_favorites

from .selectors import count_by_area, filter_visible, is_inside_province, select_featured, select_food_picks


def is_showing_demo_data() -> bool:
    return get_settings().demo_data_visible


def visible_restaurants(db: Session) -> list[dict[str, Any]]:
    return filter_visible(list_catalog_restaurants(db), is_showing_demo_data())


def get_area_cards(db: Session, restaurants: list[dict[str, Any]]) -> list[dict[str, Any]]:
    counts = count_by_area(restaurants)
    return [{**area, "placeCount": counts.get(area["slug"], 0)} for area in list_active_areas(db)]


def get_place_boards(restaurants: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    """Featured places and local-food picks come from one catalog read so they never repeat each other."""
    featured = select_featured(restaurants, 5)
    food = select_food_picks(restaurants, [item["id"] for item in featured], 6)
    return {"featured": featured, "food": food}


def get_map_pins(restaurants: list[dict[str, Any]]) -> list[dict[str, float]]:
    return [
        {"latitude": place["latitude"], "longitude": place["longitude"]}
        for place in restaurants
        if is_inside_province(place["latitude"], place["longitude"])
    ]


def _empty_personal_board() -> dict[str, Any]:
    return {"favoriteCount": 0, "tourCount": 0, "latestTour": None}


def get_personal_board(db: Session, user_id: str) -> dict[str, Any]:
    """Signed-in (or guest with a row) only; never cached (personal data)."""
    from app.modules.itineraries import list_user_food_tours  # local import: itineraries depends on more modules

    tours = list_user_food_tours(db, user_id)
    latest = tours[0] if tours else None
    latest_tour = None
    if latest is not None:
        area = latest.get("area")
        summary = latest["summary"]
        latest_tour = {
            "id": latest["id"],
            "title": latest["title"],
            "areaNameVi": area["nameVi"] if area else None,
            "areaNameEn": area["nameEn"] if area else None,
            "coverImageUrl": area["coverImageUrl"] if area else None,
            "stopCount": summary["stopCount"],
            "totalCost": summary["totalCost"],
            "totalDistanceKm": summary["totalDistanceKm"],
            "totalTravelMinutes": summary["totalTravelMinutes"],
        }
    return {"favoriteCount": count_favorites(db, user_id), "tourCount": len(tours), "latestTour": latest_tour}


def _user_exists(db: Session, user_id: str) -> bool:
    return db.scalar(select(User.id).where(User.id == user_id, User.deleted_at.is_(None))) is not None


def get_home(db: Session, session: AuthSession | None) -> dict[str, Any]:
    restaurants = visible_restaurants(db)
    personal = None
    if session is not None:
        # A guest that never saved anything has no row: show an empty board without touching other modules.
        exists = _user_exists(db, session.user_id)
        personal = get_personal_board(db, session.user_id) if exists else _empty_personal_board()
    return {
        "showDemoData": is_showing_demo_data(),
        "areas": get_area_cards(db, restaurants),
        **get_place_boards(restaurants),
        "mapPins": get_map_pins(restaurants),
        "personal": personal,
    }
