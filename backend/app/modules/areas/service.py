from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.cache import AREAS_CACHE, cached
from app.models import Area

AREAS_TTL_SECONDS = 3600


def area_to_public_dict(area: Area) -> dict[str, Any]:
    """`publicAreaSelect` of src/modules/areas/area-service.ts @ 33cca9a."""
    return {
        "id": area.id,
        "slug": area.slug,
        "nameVi": area.name_vi,
        "nameEn": area.name_en,
        "summaryVi": area.summary_vi,
        "summaryEn": area.summary_en,
        "coverImageUrl": area.cover_image_url,
        "coverImageAlt": area.cover_image_alt,
        "coverImageCredit": area.cover_image_credit,
        "latitude": area.latitude,
        "longitude": area.longitude,
        "sortOrder": area.sort_order,
        "isFeatured": area.is_featured,
    }


def _load_active_areas(db: Session) -> list[dict[str, Any]]:
    areas = db.scalars(select(Area).where(Area.is_active.is_(True)).order_by(Area.sort_order.asc(), Area.name_vi.asc()))
    return [area_to_public_dict(area) for area in areas]


def list_active_areas(db: Session) -> list[dict[str, Any]]:
    """Port of listActiveAreas(): active areas ordered for display (cached 1 h). Treat the result as read-only."""
    return cached(AREAS_CACHE, AREAS_TTL_SECONDS, lambda: _load_active_areas(db))
