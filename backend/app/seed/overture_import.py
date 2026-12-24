"""Import food places from Overture Maps (fetched by backend/scripts/fetch_overture.py) as HIDDEN restaurants.

`python -m app.cli import-overture [--file data_clean/external/overture-food.json] [--min-confidence 0.7] [--dry-run]`

- Kept: confidence >= min, not closed, in Vietnam, address not in Quảng Bình / Thừa Thiên Huế, within MAX_AREA_KM of
  one of the catalog areas, and a food category we can map to RestaurantType.
- Skipped as duplicates: same folded name as an existing restaurant within NAME_DUP_KM, or one name containing the
  other within NEAR_DUP_KM; also duplicates inside the Overture file itself.
- New rows: isActive = false, no prices (hasPriceInfo false), no invented description; `sources` keep the Overture id
  and the place's own links; `flags` = source:overture, licence (CDLA-Permissive-2.0), needs_review.
- Re-runs update only rows still flagged source:overture and never edited by an admin; they never re-show a row.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.text import slugify
from app.models import Area, PriceRange, Restaurant, RestaurantType
from app.seed.wiki_import import _fold, _km, _outside_old_quang_tri

DEFAULT_FILE = "data_clean/external/overture-food.json"
MAX_AREA_KM = 35
NAME_DUP_KM = 1.0
NEAR_DUP_KM = 0.15
FLAGS = ["source:overture", "license:CDLA-Permissive-2.0", "needs_review"]
# Names that are clearly not places to eat (Overture/Meta categories are sometimes wrong). Food words win: a name
# with "coffee", "nhà hàng", "quán"... is kept even if it also says karaoke ("Nhà Hàng- Karaoke Quỳnh Anh").
NOT_FOOD = re.compile(
    r"billiard|bida|bi-a|siêu thị|khách sạn|hotel|thuốc|phụ kiện|giày|dép|điện thoại|điện máy|istore|công ty|"
    r"gà chọi|car spa|chăm sóc xe|cho thuê|xe ghép|xe \d+ chỗ|hồng sâm|nhà spaces|karaoke|cửa hàng|shop giày",
    re.IGNORECASE,
)
FOOD_WORD = re.compile(  # whole words only: "ăn" must not match "Đăng"
    r"(?<!\w)(?:coffee|cafe|café|cà phê|caphe|nhà hàng|quán|restaurant|bánh|bún|phở|cơm|mì|mỳ|lẩu|nướng|ốc|hải sản|chè|"
    r"trà|tea|kem|ăn|food|beer|bia|nhậu|gà|bò|cháo|xôi|pizza|sushi|bakery)(?!\w)",
    re.IGNORECASE,
)
OTHER_PROVINCE = re.compile(r"quảng bình|quang binh|huế|hue\b|thừa thiên|thua thien", re.IGNORECASE)

CAFE = {"coffee_shop", "cafe", "bubble_tea_shop", "tea_room", "coffee_roastery"}
DESSERT = {
    "bakery",
    "ice_cream_shop",
    "dessert_shop",
    "frozen_yogurt_shop",
    "cupcake_shop",
    "gelato_shop",
    "candy_store",
}
STREET = {"fast_food_restaurant"}
EATERY = {"diner", "delicatessen", "food_and_drink", "cafeteria", "soup_restaurant", "breakfast_and_brunch_restaurant"}
SKIP = {"internet_cafe"}


def restaurant_type(category: str | None, taxonomy: str | None) -> RestaurantType | None:
    key = taxonomy or category or ""
    if key in SKIP:
        return None
    if key in CAFE or category == "non_alcoholic_beverage_venue":
        return RestaurantType.CAFE
    if key in DESSERT:
        return RestaurantType.DESSERT_SHOP
    if key in STREET:
        return RestaurantType.STREET_FOOD
    if key in EATERY:
        return RestaurantType.LOCAL_EATERY
    if category in ("restaurant", "bar", "casual_eatery") or key.endswith(("restaurant", "pub", "bar", "gastropub")):
        return RestaurantType.RESTAURANT
    return None


def local_phone(phones: list[str] | None) -> str | None:
    """'+84 905 123 456' -> '0905123456' (the format used in the rest of the catalog)."""
    for raw in phones or []:
        digits = re.sub(r"\D", "", raw)
        if digits.startswith("84") and len(digits) >= 11:
            digits = "0" + digits[2:]
        if 9 <= len(digits) <= 11:
            return digits
    return None


def keep(record: dict[str, Any], min_confidence: float) -> bool:
    return (
        bool(record.get("name"))
        and (record.get("confidence") or 0) >= min_confidence
        and record.get("status") in (None, "open")
        and record.get("country") in (None, "VN")
        and not OTHER_PROVINCE.search(record.get("address") or "")
        and not (NOT_FOOD.search(record["name"]) and not FOOD_WORD.search(_strip_not_food(record["name"])))
        and not _outside_old_quang_tri(record["lat"], record["lon"])
    )


def _strip_not_food(name: str) -> str:
    return NOT_FOOD.sub(" ", name)


def _unique_slug(base: str, taken: set[str], area_slug: str) -> str:
    for candidate in (base, f"{base}-{area_slug}"):
        if candidate not in taken:
            return candidate
    n = 2
    while f"{base}-{area_slug}-{n}" in taken:
        n += 1
    return f"{base}-{area_slug}-{n}"


def import_overture(
    db: Session, file: str | None = None, min_confidence: float = 0.7, dry_run: bool = False
) -> dict[str, Any]:
    payload = json.loads(Path(file or DEFAULT_FILE).read_text(encoding="utf-8"))
    records = payload["records"]
    areas = list(db.scalars(select(Area)))
    existing = list(db.scalars(select(Restaurant).where(Restaurant.deleted_at.is_(None))))
    by_overture_id = {s.split(":", 1)[1]: r for r in existing for s in (r.sources or []) if s.startswith("overture:")}
    taken = {r.slug for r in existing}
    summary: dict[str, Any] = {
        "release": payload.get("release"),
        "records": len(records),
        "filtered": 0,
        "unmappedType": 0,
        "duplicates": [],
        "created": 0,
        "updated": 0,
        "byArea": {},
        "byType": {},
    }
    accepted: list[dict[str, Any]] = []  # Overture rows kept in this run (for in-file duplicates)

    for record in sorted(records, key=lambda r: -(r.get("confidence") or 0)):
        if not keep(record, min_confidence):
            summary["filtered"] += 1
            continue
        kind = restaurant_type(record.get("category"), record.get("taxonomy"))
        if kind is None:
            summary["unmappedType"] += 1
            continue
        area = min(areas, key=lambda a: _km(record["lat"], record["lon"], a.latitude, a.longitude))
        if _km(record["lat"], record["lon"], area.latitude, area.longitude) > MAX_AREA_KM:
            summary["filtered"] += 1
            continue
        name = re.sub(r"\s+", " ", record["name"]).strip()
        folded = _fold(name)

        row = by_overture_id.get(record["id"])
        if row is None:
            dup = _duplicate(folded, record, existing, accepted)
            if dup:
                summary["duplicates"].append(f"{name} ≈ {dup}")
                continue
        elif "source:overture" not in (row.flags or []) or row.edited_fields:
            continue

        accepted.append({"folded": folded, "lat": record["lat"], "lon": record["lon"], "name": name})
        summary["byArea"][area.slug] = summary["byArea"].get(area.slug, 0) + 1
        summary["byType"][kind.value] = summary["byType"].get(kind.value, 0) + 1
        if dry_run:
            summary["created" if row is None else "updated"] += 1
            continue
        if row is None:
            slug = _unique_slug(slugify(name) or f"quan-{record['id'][:8]}", taken, area.slug)
            taken.add(slug)
            row = Restaurant(
                slug=slug,
                is_active=False,
                is_demo=False,
                description="",
                cultural_story="",
                eating_tips="",
                price_range=PriceRange.MODERATE,
                min_price=0,
                max_price=0,
                has_price_info=False,
                average_meal_minutes=45,
                rating_average=0,
                rating_count=0,
            )
            db.add(row)
            existing.append(row)
            summary["created"] += 1
        else:
            summary["updated"] += 1
        row.name = name
        row.area_id = area.id
        row.address = (record.get("address") or "").strip()
        row.latitude = record["lat"]
        row.longitude = record["lon"]
        row.type = kind
        row.phone = local_phone(record.get("phones"))
        row.sources = [f"overture:{record['id']}", *(record.get("websites") or []), *(record.get("socials") or [])]
        row.flags = list(FLAGS) + [f"overture:confidence:{record['confidence']:.2f}"]
    if not dry_run:
        db.commit()
    return summary


def _duplicate(folded: str, record: dict[str, Any], existing: list[Restaurant], accepted: list[dict[str, Any]]):
    lat, lon = record["lat"], record["lon"]
    for r in existing:
        other = _fold(r.name)
        km = _km(lat, lon, r.latitude, r.longitude)
        if (other == folded and km < NAME_DUP_KM) or ((folded in other or other in folded) and km < NEAR_DUP_KM):
            return r.name
    for a in accepted:
        km = _km(lat, lon, a["lat"], a["lon"])
        if (a["folded"] == folded and km < NAME_DUP_KM) or (
            (folded in a["folded"] or a["folded"] in folded) and km < NEAR_DUP_KM
        ):
            return f"{a['name']} (Overture)"
    return None
