"""Load the cleaned real catalog (data_clean/catalog/*.json) into the database (2026-12-22).

Idempotent: records are matched by slug and updated in place; their images are replaced. Demo data is untouched.
Real data is never flagged isDemo. Restaurants need coordinates (map, routing), so records without them are skipped
and reported. Prices are unknown for this data: hasPriceInfo=false keeps them out of price filters and the planner.
"""

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import (
    Area,
    Place,
    PlaceImage,
    PriceRange,
    Restaurant,
    RestaurantImage,
    RestaurantType,
    Stay,
    StayImage,
)

MEDIA_PREFIX = "/api/media/catalog/"
TYPE_BY_CATEGORY = {
    "restaurant": RestaurantType.RESTAURANT,
    "street_food": RestaurantType.STREET_FOOD,
    "cafe": RestaurantType.CAFE,
}
LABEL_BY_CATEGORY = {"restaurant": "Nhà hàng", "street_food": "Quán ăn vặt", "cafe": "Quán cà phê"}


def catalog_root(directory: str | None = None) -> Path:
    root = Path(directory or get_settings().catalog_dir)
    if not root.is_absolute():
        root = Path(__file__).resolve().parents[2] / root
    return root


def media_url(file: str) -> str:
    """data_clean-relative `images/menus/x/01.jpg` -> `/api/media/catalog/menus/x/01.jpg`."""
    return MEDIA_PREFIX + file.removeprefix("images/")


def _coords(record: dict[str, Any]) -> tuple[float | None, float | None]:
    point = record.get("coordinates") or {}
    return point.get("lat"), point.get("lng")


def _upsert(db: Session, model, slug: str):
    existing = db.scalar(select(model).where(model.slug == slug))
    if existing is not None:
        return existing, False
    instance = model(slug=slug)
    db.add(instance)
    return instance, True


def _description(name: str, category: str, area: Area) -> str:
    # Only facts we hold; the owner fills in the rest from the admin panel.
    return f"{LABEL_BY_CATEGORY[category]} ở {area.name_vi}. Thông tin chi tiết đang được cập nhật."


def _sharpest_first(root: Path, images: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Many source photos are small web images; the cover (first image) should be the one with the most pixels."""
    from PIL import Image

    def pixels(img: dict[str, Any]) -> int:
        try:
            with Image.open(root / img["file"]) as im:
                return im.width * im.height
        except OSError:
            return 0

    return sorted(images, key=pixels, reverse=True)


def import_catalog(db: Session, directory: str | None = None) -> dict[str, Any]:
    root = catalog_root(directory)
    load = lambda name: json.loads((root / "catalog" / f"{name}.json").read_text(encoding="utf-8"))  # noqa: E731
    places, hotels, restaurants = load("places"), load("hotels"), load("restaurants")
    areas = {area.slug: area for area in db.scalars(select(Area))}
    missing_areas = sorted({r["areaSlug"] for r in places + hotels + restaurants} - set(areas))
    if missing_areas:
        raise SystemExit(f"Areas missing in the database (run the seed first): {', '.join(missing_areas)}")

    summary: dict[str, Any] = {"places": 0, "stays": 0, "restaurants": 0, "created": 0, "skipped": []}

    for index, record in enumerate(places):
        place, created = _upsert(db, Place, record["slug"])
        lat, lng = _coords(record)
        place.area_id = areas[record["areaSlug"]].id
        place.code = record.get("code")
        place.name_vi = record["nameVi"]
        place.subtitle_vi = record.get("subtitleVi")
        place.description_vi = record.get("descriptionVi") or ""
        place.address = record.get("addressVi") or ""
        place.latitude, place.longitude = lat, lng
        place.sources = record.get("sources", [])
        place.flags = record.get("flags", [])
        place.sort_order = index
        place.is_active, place.is_demo = True, False
        place.images = [
            PlaceImage(url=media_url(img["file"]), alt=f"{record['nameVi']}, ảnh {i + 1}", sort_order=i)
            for i, img in enumerate(_sharpest_first(root, record.get("images", [])))
        ]
        summary["places"] += 1
        summary["created"] += created

    stays_by_slug: dict[str, Stay] = {}
    for record in hotels:
        stay, created = _upsert(db, Stay, record["slug"])
        lat, lng = _coords(record)
        stay.area_id = areas[record["areaSlug"]].id
        stay.name = record["nameVi"]
        stay.address = record.get("addressVi") or ""
        stay.latitude, stay.longitude = lat, lng
        stay.phones = record.get("phones", [])
        stay.services = record.get("services", ["lodging"])
        stay.sources = record.get("sources", [])
        stay.flags = record.get("flags", [])
        stay.is_active, stay.is_demo = True, False
        stay.images = [
            StayImage(url=media_url(img["file"]), alt=f"{record['nameVi']}, ảnh {i + 1}", sort_order=i)
            for i, img in enumerate(_sharpest_first(root, record.get("images", [])))
        ]
        stays_by_slug[record["slug"]] = stay
        summary["stays"] += 1
        summary["created"] += created

    db.flush()  # stay ids for the dining records below

    # Restaurants, plus the stays that also run a restaurant (one establishment, linked by stayId).
    dining = [
        {
            **h,
            "category": h.get("diningCategory", "restaurant"),
            "phones": h.get("phonesByService", {}).get("dining") or h.get("phones", []),
            "images": [],
            "stay": h["slug"],
        }
        for h in hotels
        if "dining" in h.get("services", [])
    ]
    for record in restaurants + dining:
        lat, lng = _coords(record)
        if lat is None or lng is None:
            summary["skipped"].append({"slug": record["slug"], "reason": "no coordinates"})
            continue
        restaurant, created = _upsert(db, Restaurant, record["slug"])
        if not created and restaurant.is_demo:
            summary["skipped"].append({"slug": record["slug"], "reason": "slug used by demo data"})
            continue
        area = areas[record["areaSlug"]]
        restaurant.area_id = area.id
        restaurant.name = record["nameVi"]
        restaurant.address = record.get("addressVi") or ""
        restaurant.latitude, restaurant.longitude = lat, lng
        restaurant.type = TYPE_BY_CATEGORY[record["category"]]
        restaurant.phone = ", ".join(record.get("phones") or []) or None
        restaurant.stay_id = stays_by_slug[record["stay"]].id if record.get("stay") else None
        if created:  # editorial fields are owned by the admin panel once the record exists
            restaurant.description = _description(record["nameVi"], record["category"], area)
            restaurant.cultural_story = ""
            restaurant.eating_tips = ""
            restaurant.price_range = PriceRange.MODERATE
            restaurant.min_price = restaurant.max_price = 0
            restaurant.has_price_info = False
            restaurant.average_meal_minutes = 45
            restaurant.rating_average, restaurant.rating_count = 0, 0
        restaurant.is_active, restaurant.is_demo = True, False
        photos = [("photo", img) for img in record.get("images", [])]
        menus = [("menu", img) for img in record.get("menuImages", [])]
        restaurant.images = [
            RestaurantImage(
                url=media_url(img["file"]),
                alt=f"{'Menu' if kind == 'menu' else 'Ảnh'} {record['nameVi']}, {i + 1}",
                sort_order=i,
                kind=kind,
            )
            for i, (kind, img) in enumerate(photos + menus)
        ]
        summary["restaurants"] += 1
        summary["created"] += created

    db.commit()
    return summary
