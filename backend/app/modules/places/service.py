"""Read-only catalog of places (Place) and stays (Stay). Demo rows follow the demo-data visibility rule."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.cache import cached
from app.core.config import get_settings
from app.core.text import slugify, vi_sort_key
from app.models import Place, Restaurant, Stay
from app.modules.catalog import area_summary

TTL_SECONDS = 300
PLACES_CACHE = "places"
STAYS_CACHE = "stays"


def _fold(value: str) -> str:
    """Accent- and case-insensitive text for search ("cau hien luong" finds "Cầu Hiền Lương")."""
    return slugify(value or "").replace("-", " ")


EXCERPT_CHARS = 220


def _excerpt(text: str) -> str:
    text = " ".join((text or "").split())
    if len(text) <= EXCERPT_CHARS:
        return text
    cut = text[:EXCERPT_CHARS].rsplit(" ", 1)[0]
    return cut + "…"


def _images(images) -> list[dict[str, Any]]:
    out = []
    for image in sorted(images, key=lambda image: image.sort_order):
        item: dict[str, Any] = {"url": image.url, "alt": image.alt}
        if getattr(image, "credit", None) or getattr(image, "license", None):
            item["credit"] = {"author": image.credit, "license": image.license, "sourceUrl": image.source_url}
        out.append(item)
    return out


def _visible(model):
    clauses = [model.is_active.is_(True)]
    if not get_settings().demo_data_visible:
        clauses.append(model.is_demo.is_(False))
    return clauses


def place_card(place: Place) -> dict[str, Any]:
    images = _images(place.images)
    return {
        "slug": place.slug,
        "nameVi": place.name_vi,
        "nameEn": place.name_en,
        "subtitleVi": place.subtitle_vi,
        "excerptVi": _excerpt(place.description_vi),
        "address": place.address,
        "latitude": place.latitude,
        "longitude": place.longitude,
        "area": area_summary(place.area),
        "image": images[0] if images else None,
        "imageCount": len(images),
        "isDemo": place.is_demo,
    }


def _load_places(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Place).where(*_visible(Place)).options(selectinload(Place.images), selectinload(Place.area))
    )
    return [place_card(place) for place in sorted(rows, key=lambda p: (p.area.sort_order, p.sort_order))]


def list_places(db: Session, area: str | None = None, q: str | None = None) -> list[dict[str, Any]]:
    places = cached(PLACES_CACHE, TTL_SECONDS, lambda: _load_places(db))
    if area:
        places = [p for p in places if p["area"]["slug"] == area]
    if q:
        needle = _fold(q)
        places = [p for p in places if needle in _fold(p["nameVi"]) or needle in _fold(p["address"])]
    return places


def get_place(db: Session, slug: str) -> dict[str, Any] | None:
    place = db.scalar(select(Place).where(Place.slug == slug, *_visible(Place)).options(selectinload(Place.images)))
    if place is None:
        return None
    return {
        **place_card(place),
        "code": place.code,
        "descriptionVi": place.description_vi,
        "openingHoursVi": place.opening_hours_vi,
        "ticketPriceVi": place.ticket_price_vi,
        "images": _images(place.images),
        "nearbyStays": [stay_card(s) for s in _nearby(db, Stay, place)],
    }


def stay_card(stay: Stay) -> dict[str, Any]:
    images = _images(stay.images)
    return {
        "slug": stay.slug,
        "name": stay.name,
        "address": stay.address,
        "latitude": stay.latitude,
        "longitude": stay.longitude,
        "phones": stay.phones,
        "services": stay.services,
        "area": area_summary(stay.area),
        "image": images[0] if images else None,
        "isDemo": stay.is_demo,
    }


def _load_stays(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(select(Stay).where(*_visible(Stay)).options(selectinload(Stay.images), selectinload(Stay.area)))
    return [stay_card(s) for s in sorted(rows, key=lambda s: (s.area.sort_order, vi_sort_key(s.name)))]


def list_stays(db: Session, area: str | None = None, q: str | None = None) -> list[dict[str, Any]]:
    stays = cached(STAYS_CACHE, TTL_SECONDS, lambda: _load_stays(db))
    if area:
        stays = [s for s in stays if s["area"]["slug"] == area]
    if q:
        needle = _fold(q)
        stays = [s for s in stays if needle in _fold(s["name"]) or needle in _fold(s["address"])]
    return stays


def get_stay(db: Session, slug: str) -> dict[str, Any] | None:
    stay = db.scalar(select(Stay).where(Stay.slug == slug, *_visible(Stay)).options(selectinload(Stay.images)))
    if stay is None:
        return None
    restaurant = db.scalar(select(Restaurant.slug).where(Restaurant.stay_id == stay.id, Restaurant.is_active.is_(True)))
    return {**stay_card(stay), "images": _images(stay.images), "restaurantSlug": restaurant}


def _nearby(db: Session, model, place: Place, limit: int = 4):
    """Same area, ordered by straight-line distance when both have coordinates."""
    rows = list(db.scalars(select(model).where(model.area_id == place.area_id, *_visible(model))))
    if place.latitude is None or place.longitude is None:
        return rows[:limit]

    def distance(row):
        if row.latitude is None or row.longitude is None:
            return float("inf")
        return (row.latitude - place.latitude) ** 2 + (row.longitude - place.longitude) ** 2

    return sorted(rows, key=distance)[:limit]
