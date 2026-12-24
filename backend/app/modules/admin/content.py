"""Admin content management: tourist places, stays, areas (text) and the photo galleries of places, stays and
restaurants (2026-12-23). Restaurant fields themselves are edited through service.update_admin_restaurant.

Rules
- Soft delete only: records are hidden with `isActive=false` (tours, favorites and the importer reference them).
- Every admin write records the changed fields in `editedFields` (camelCase; "images" for gallery changes) together
  with `editedAt`/`editedById`. The catalog importer never overwrites a field listed there.
- Writes drop the public caches that show the record and notify the assistant knowledge index (knowledge.py).
"""

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, invalidate
from app.core.errors import AppError
from app.core.serialize import plain
from app.core.text import slugify
from app.models import Area, FoodTourStop, Place, PlaceImage, Restaurant, RestaurantImage, Stay, StayImage, User
from app.models.entities import utcnow
from app.modules.media.uploads import delete_upload, save_upload
from app.modules.places.service import PLACES_CACHE, STAYS_CACHE, _fold

from . import knowledge
from .content_schemas import (
    BULK_MAX_MATCHING,
    AdminBulkInput,
    AdminCreatePlaceInput,
    AdminCreateStayInput,
    AdminReorderImagesInput,
    AdminUpdateAreaInput,
    AdminUpdateImageInput,
    AdminUpdatePlaceInput,
    AdminUpdateStayInput,
    ContentListQuery,
    ListFilter,
)

NEEDS_REVIEW = "needs_review"

# ---------------------------------------------------------------- shared helpers


def camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(part.capitalize() for part in rest)


def mark_edited(record: Any, fields: Iterable[str], actor_id: str | None) -> None:
    """Remember which fields an admin owns now (camelCase), so the catalog importer leaves them alone."""
    names = list(dict.fromkeys([*(record.edited_fields or []), *fields]))
    record.edited_fields = names  # new list: JSONB columns only notice reassignment
    record.edited_at = utcnow()
    record.edited_by_id = actor_id
    record.updated_at = utcnow()


def invalidate_public(kind: str) -> None:
    """Drop the process caches of public lists that show `kind` records."""
    names = {
        "places": (PLACES_CACHE,),
        "stays": (STAYS_CACHE,),
        "restaurants": (CATALOG_CACHE, AREAS_CACHE),
        "areas": (AREAS_CACHE, CATALOG_CACHE, PLACES_CACHE, STAYS_CACHE),
    }[kind]
    invalidate(*names)


def _changed(kind: str, record_id: str) -> None:
    invalidate_public(kind)
    knowledge.record_changed(kind, record_id)


def _area_ref(area: Area) -> dict[str, Any]:
    return {"id": area.id, "slug": area.slug, "nameVi": area.name_vi, "nameEn": area.name_en}


def _require_area(db: Session, area_id: str) -> Area:
    area = db.get(Area, area_id)
    if area is None:
        raise AppError("AREA_NOT_FOUND", "Area not found.", 404, {"areaId": "Area not found."})
    return area


def unique_slug(db: Session, model: Any, name: str, fallback: str) -> str:
    base = slugify(name, max_length=70) or fallback
    slug, suffix = base, 2
    while db.scalar(select(model.id).where(model.slug == slug)) is not None:
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


def _editor_names(db: Session, records: list[Any]) -> dict[str, str]:
    ids = {r.edited_by_id for r in records if r.edited_by_id}
    if not ids:
        return {}
    return dict(db.execute(select(User.id, User.full_name).where(User.id.in_(ids))).all())


def _audit(record: Any, editors: dict[str, str]) -> dict[str, Any]:
    return {
        "editedFields": list(record.edited_fields or []),
        "editedAt": record.edited_at,
        "editedBy": editors.get(record.edited_by_id) if record.edited_by_id else None,
        "updatedAt": record.updated_at,
        "createdAt": record.created_at,
    }


def image_dicts(images: Iterable[Any]) -> list[dict[str, Any]]:
    return [
        {
            "id": image.id,
            "url": image.url,
            "alt": image.alt,
            "sortOrder": image.sort_order,
            **({"kind": image.kind} if isinstance(image, RestaurantImage) else {}),
        }
        for image in sorted(images, key=lambda image: image.sort_order)
    ]


def _paginate(rows: list[Any], query: ContentListQuery) -> tuple[list[Any], dict[str, int]]:
    total = len(rows)
    start = (query.page - 1) * query.limit
    pagination = {
        "page": query.page,
        "limit": query.limit,
        "total": total,
        "totalPages": max(1, -(-total // query.limit)),
    }
    return rows[start : start + query.limit], pagination


def _apply(record: Any, data: Any, fields: set[str]) -> list[str]:
    """Copy the given (snake_case) fields onto the record; returns their camelCase names for `editedFields`."""
    changed = []
    for field in sorted(fields):
        value = getattr(data, field)
        if getattr(record, field) != value:
            setattr(record, field, value)
            changed.append(camel(field))
    return changed


def flag_filters(model: Any, query: ListFilter) -> list[ColumnElement[bool]]:
    """`review` / `source` list filters on the JSONB `flags` column (`flags @> '["needs_review"]'`)."""
    where = []
    if query.review:
        where.append(model.flags.contains([query.review]))
    if query.source:
        where.append(model.flags.contains([f"source:{query.source}"]))
    return where


def _provenance(record: Any) -> dict[str, Any]:
    return {"flags": list(record.flags or []), "sources": list(record.sources or [])}


def _list(db: Session, model: Any, options: list[Any], query: ListFilter, haystack, order) -> list[Any]:
    """Catalog tables are small (hundreds of rows): filter by area/status/flags in SQL, search accent-insensitively in
    Python."""
    stmt = select(model).options(*options).where(*flag_filters(model, query))
    if query.area_id:
        stmt = stmt.where(model.area_id == query.area_id)
    if query.active is not None:
        stmt = stmt.where(model.is_active.is_(query.active))
    rows = list(db.scalars(stmt))
    if query.q:
        needle = _fold(query.q)
        rows = [row for row in rows if any(needle in _fold(text or "") for text in haystack(row))]
    return sorted(rows, key=order)


def _cover(images: list[Any]) -> dict[str, str] | None:
    ordered = sorted(images, key=lambda image: image.sort_order)
    return {"url": ordered[0].url, "alt": ordered[0].alt} if ordered else None


# ---------------------------------------------------------------- places


def _place_options() -> list[Any]:
    return [selectinload(Place.images), selectinload(Place.area)]


def _place_summary(place: Place) -> dict[str, Any]:
    return {
        "id": place.id,
        "slug": place.slug,
        "nameVi": place.name_vi,
        "subtitleVi": place.subtitle_vi,
        "address": place.address,
        "hasCoordinates": place.latitude is not None and place.longitude is not None,
        "isActive": place.is_active,
        "isDemo": place.is_demo,
        "area": _area_ref(place.area),
        "image": _cover(place.images),
        "imageCount": len(place.images),
        "edited": bool(place.edited_fields),
        **_provenance(place),
        "updatedAt": place.updated_at,
    }


def _place_detail(db: Session, place: Place) -> dict[str, Any]:
    stops = db.scalar(select(func.count()).select_from(FoodTourStop).where(FoodTourStop.place_id == place.id)) or 0
    return plain(
        {
            "id": place.id,
            "slug": place.slug,
            "code": place.code,
            "nameVi": place.name_vi,
            "nameEn": place.name_en,
            "subtitleVi": place.subtitle_vi,
            "descriptionVi": place.description_vi,
            "address": place.address,
            "latitude": place.latitude,
            "longitude": place.longitude,
            "openingHoursVi": place.opening_hours_vi,
            "ticketPriceVi": place.ticket_price_vi,
            "sortOrder": place.sort_order,
            "isActive": place.is_active,
            "isDemo": place.is_demo,
            "area": _area_ref(place.area),
            "images": image_dicts(place.images),
            **_provenance(place),
            "_count": {"tourStops": stops},
            **_audit(place, _editor_names(db, [place])),
        }
    )


def _place_rows(db: Session, query: ListFilter) -> list[Place]:
    return _list(
        db,
        Place,
        _place_options(),
        query,
        lambda p: (p.name_vi, p.address, p.subtitle_vi, p.slug),
        lambda p: (p.area.sort_order, p.sort_order, p.name_vi),
    )


def list_admin_places(db: Session, query: ContentListQuery) -> dict[str, Any]:
    rows = _place_rows(db, query)
    page, pagination = _paginate(rows, query)
    return {"items": [plain(_place_summary(p)) for p in page], "pagination": pagination}


def _get_place(db: Session, place_id: str) -> Place:
    db.expire_all()
    place = db.scalar(select(Place).where(Place.id == place_id).options(*_place_options()))
    if place is None:
        raise AppError("NOT_FOUND", "Place not found.", 404)
    return place


def get_admin_place(db: Session, place_id: str) -> dict[str, Any]:
    return _place_detail(db, _get_place(db, place_id))


def create_admin_place(db: Session, data: AdminCreatePlaceInput, actor_id: str) -> dict[str, Any]:
    _require_area(db, data.area_id)
    next_order = db.scalar(select(func.coalesce(func.max(Place.sort_order), -1))) + 1
    place = Place(slug=unique_slug(db, Place, data.name_vi, "dia-diem"), sort_order=next_order, is_demo=False)
    for field in set(data.model_fields_set) | {"area_id", "name_vi"}:
        setattr(place, field, getattr(data, field))
    place.description_vi = place.description_vi or ""
    place.address = place.address or ""
    place.is_active = True if data.is_active is None else data.is_active
    place.edited_fields = []
    mark_edited(place, ["created"], actor_id)
    db.add(place)
    db.commit()
    _changed("places", place.id)
    return get_admin_place(db, place.id)


def update_admin_place(db: Session, place_id: str, data: AdminUpdatePlaceInput, actor_id: str) -> dict[str, Any]:
    place = _get_place(db, place_id)
    if "area_id" in data.model_fields_set:
        _require_area(db, data.area_id)
    changed = _apply(place, data, set(data.model_fields_set))
    if changed:
        mark_edited(place, changed, actor_id)
        db.commit()
        _changed("places", place_id)
    return get_admin_place(db, place_id)


# ---------------------------------------------------------------- stays


def _stay_options() -> list[Any]:
    return [selectinload(Stay.images), selectinload(Stay.area)]


def _stay_summary(stay: Stay) -> dict[str, Any]:
    return {
        "id": stay.id,
        "slug": stay.slug,
        "name": stay.name,
        "address": stay.address,
        "phones": list(stay.phones or []),
        "services": list(stay.services or []),
        "hasCoordinates": stay.latitude is not None and stay.longitude is not None,
        "isActive": stay.is_active,
        "isDemo": stay.is_demo,
        "area": _area_ref(stay.area),
        "image": _cover(stay.images),
        "imageCount": len(stay.images),
        "edited": bool(stay.edited_fields),
        **_provenance(stay),
        "updatedAt": stay.updated_at,
    }


def _stay_detail(db: Session, stay: Stay) -> dict[str, Any]:
    restaurant = db.execute(select(Restaurant.id, Restaurant.name).where(Restaurant.stay_id == stay.id)).first()
    return plain(
        {
            **_stay_summary(stay),
            "latitude": stay.latitude,
            "longitude": stay.longitude,
            "images": image_dicts(stay.images),
            "restaurant": {"id": restaurant.id, "name": restaurant.name} if restaurant else None,
            **_audit(stay, _editor_names(db, [stay])),
        }
    )


def _stay_rows(db: Session, query: ListFilter) -> list[Stay]:
    return _list(
        db,
        Stay,
        _stay_options(),
        query,
        lambda s: (s.name, s.address, s.slug, *(s.phones or [])),
        lambda s: (s.area.sort_order, _fold(s.name)),
    )


def list_admin_stays(db: Session, query: ContentListQuery) -> dict[str, Any]:
    rows = _stay_rows(db, query)
    page, pagination = _paginate(rows, query)
    return {"items": [plain(_stay_summary(s)) for s in page], "pagination": pagination}


def _get_stay(db: Session, stay_id: str) -> Stay:
    db.expire_all()
    stay = db.scalar(select(Stay).where(Stay.id == stay_id).options(*_stay_options()))
    if stay is None:
        raise AppError("NOT_FOUND", "Stay not found.", 404)
    return stay


def get_admin_stay(db: Session, stay_id: str) -> dict[str, Any]:
    return _stay_detail(db, _get_stay(db, stay_id))


def create_admin_stay(db: Session, data: AdminCreateStayInput, actor_id: str) -> dict[str, Any]:
    _require_area(db, data.area_id)
    stay = Stay(slug=unique_slug(db, Stay, data.name, "cho-nghi"), is_demo=False)
    for field in set(data.model_fields_set) | {"area_id", "name"}:
        setattr(stay, field, getattr(data, field))
    stay.address = stay.address or ""
    stay.phones = stay.phones or []
    stay.services = stay.services or ["lodging"]
    stay.is_active = True if data.is_active is None else data.is_active
    stay.edited_fields = []
    mark_edited(stay, ["created"], actor_id)
    db.add(stay)
    db.commit()
    _changed("stays", stay.id)
    return get_admin_stay(db, stay.id)


def update_admin_stay(db: Session, stay_id: str, data: AdminUpdateStayInput, actor_id: str) -> dict[str, Any]:
    stay = _get_stay(db, stay_id)
    if "area_id" in data.model_fields_set:
        _require_area(db, data.area_id)
    changed = _apply(stay, data, set(data.model_fields_set))
    if changed:
        mark_edited(stay, changed, actor_id)
        db.commit()
        _changed("stays", stay_id)
    return get_admin_stay(db, stay_id)


# ---------------------------------------------------------------- restaurants (list filters; fields in service.py)


def restaurant_filters(query: ListFilter) -> list[ColumnElement[bool]]:
    """WHERE clauses of the admin restaurant list (also used by bulk actions with `allMatching`)."""
    where: list[ColumnElement[bool]] = [Restaurant.deleted_at.is_(None), *flag_filters(Restaurant, query)]
    if query.area_id:
        where.append(Restaurant.area_id == query.area_id)
    if query.active is not None:
        where.append(Restaurant.is_active.is_(query.active))
    if query.q:
        where.append(
            or_(
                Restaurant.name.icontains(query.q, autoescape=True),
                Restaurant.address.icontains(query.q, autoescape=True),
                Restaurant.area.has(Area.name_vi.icontains(query.q, autoescape=True)),
            )
        )
    return where


# ---------------------------------------------------------------- bulk review (publish / hide / approve)

BULK_MODELS: dict[str, Any] = {"places": Place, "stays": Stay, "restaurants": Restaurant}


def _bulk_targets(db: Session, resource: str, data: AdminBulkInput) -> list[Any]:
    model = BULK_MODELS[resource]
    if data.all_matching:
        if resource == "places":
            rows = _place_rows(db, data)
        elif resource == "stays":
            rows = _stay_rows(db, data)
        else:
            rows = list(db.scalars(select(Restaurant).where(*restaurant_filters(data)).order_by(Restaurant.id)))
        if len(rows) > BULK_MAX_MATCHING:
            raise AppError(
                "BULK_TOO_MANY",
                f"At most {BULK_MAX_MATCHING} records can be changed at once; narrow the filter.",
                422,
                {"total": len(rows), "max": BULK_MAX_MATCHING},
            )
        return rows
    stmt = select(model).where(model.id.in_(list(dict.fromkeys(data.ids or []))))
    if resource == "restaurants":
        stmt = stmt.where(Restaurant.deleted_at.is_(None))
    return list(db.scalars(stmt))


def _record_name(record: Any) -> str:
    return record.name_vi if isinstance(record, Place) else record.name


def bulk_update(db: Session, resource: str, data: AdminBulkInput, actor_id: str) -> dict[str, Any]:
    """publish: show + drop `needs_review`; hide: hide; approve: drop `needs_review`, visibility unchanged.

    Changed fields are recorded in `editedFields` ("isActive", "flags") like the single-record editors, so importers
    never undo a review decision. Places without coordinates are not published (reported in `skipped`)."""
    records = _bulk_targets(db, resource, data)
    updated: list[str] = []
    skipped: list[dict[str, str]] = []
    for record in records:
        if data.action == "publish" and (record.latitude is None or record.longitude is None):
            skipped.append({"id": record.id, "name": _record_name(record), "reason": "NO_COORDINATES"})
            continue
        changed: list[str] = []
        flags = list(record.flags or [])
        if data.action in ("publish", "approve") and NEEDS_REVIEW in flags:
            record.flags = [flag for flag in flags if flag != NEEDS_REVIEW]
            changed.append("flags")
        visible = {"publish": True, "hide": False}.get(data.action)
        if visible is not None and record.is_active is not visible:
            record.is_active = visible
            changed.append("isActive")
        if changed:
            mark_edited(record, changed, actor_id)
            updated.append(record.id)
    if updated:
        db.commit()
        invalidate_public(resource)
        for record_id in updated:  # debounced in knowledge.py: one index rebuild for the whole batch
            knowledge.record_changed(resource, record_id)
    return {"updated": len(updated), "matched": len(records), "skipped": skipped}


# ---------------------------------------------------------------- areas (text only)


def _area_detail(area: Area) -> dict[str, Any]:
    return plain(
        {
            "id": area.id,
            "slug": area.slug,
            "nameVi": area.name_vi,
            "nameEn": area.name_en,
            "summaryVi": area.summary_vi,
            "summaryEn": area.summary_en,
            "descriptionVi": area.description_vi,
            "descriptionEn": area.description_en,
            "coverImageUrl": area.cover_image_url,
            "coverImageAlt": area.cover_image_alt,
            "coverImageCredit": area.cover_image_credit,
            "isActive": area.is_active,
            "updatedAt": area.updated_at,
        }
    )


def get_admin_area(db: Session, area_id: str) -> dict[str, Any]:
    db.expire_all()
    area = db.get(Area, area_id)
    if area is None:
        raise AppError("NOT_FOUND", "Area not found.", 404)
    return _area_detail(area)


def update_admin_area(db: Session, area_id: str, data: AdminUpdateAreaInput) -> dict[str, Any]:
    area = db.get(Area, area_id)
    if area is None:
        raise AppError("NOT_FOUND", "Area not found.", 404)
    if _apply(area, data, set(data.model_fields_set)):
        area.updated_at = utcnow()
        db.commit()
        _changed("areas", area_id)
    return get_admin_area(db, area_id)


# ---------------------------------------------------------------- images


@dataclass(frozen=True)
class _Gallery:
    model: Any
    image_model: Any
    fk: str
    label: str


GALLERIES: dict[str, _Gallery] = {
    "places": _Gallery(Place, PlaceImage, "place_id", "Place"),
    "stays": _Gallery(Stay, StayImage, "stay_id", "Stay"),
    "restaurants": _Gallery(Restaurant, RestaurantImage, "restaurant_id", "Restaurant"),
}


def _record(db: Session, resource: str, record_id: str) -> tuple[_Gallery, Any]:
    gallery = GALLERIES[resource]
    record = db.get(gallery.model, record_id)
    if record is None or getattr(record, "deleted_at", None) is not None:
        raise AppError("NOT_FOUND", f"{gallery.label} not found.", 404)
    return gallery, record


def _images(db: Session, gallery: _Gallery, record_id: str) -> list[Any]:
    fk = getattr(gallery.image_model, gallery.fk)
    return list(db.scalars(select(gallery.image_model).where(fk == record_id).order_by(gallery.image_model.sort_order)))


def list_images(db: Session, resource: str, record_id: str) -> list[dict[str, Any]]:
    _record(db, resource, record_id)
    return _gallery_result(db, resource, record_id)


def _gallery_result(db: Session, resource: str, record_id: str) -> list[dict[str, Any]]:
    db.expire_all()
    return image_dicts(_images(db, GALLERIES[resource], record_id))


def _image_written(db: Session, resource: str, record: Any, actor_id: str) -> None:
    mark_edited(record, ["images"], actor_id)
    db.commit()
    _changed(resource, record.id)


def _default_alt(resource: str, record: Any, kind: str) -> str:
    name = record.name_vi if resource == "places" else record.name
    return f"Menu {name}" if kind == "menu" else name


def add_image(
    db: Session, resource: str, record_id: str, data: bytes, alt: str | None, kind: str, actor_id: str
) -> list[dict[str, Any]]:
    gallery, record = _record(db, resource, record_id)
    if kind != "photo" and resource != "restaurants":
        raise AppError("VALIDATION_FAILED", "Only restaurant images have a kind.", 422, {"kind": "Not allowed."})
    url = save_upload(data, resource, record_id)
    fk = getattr(gallery.image_model, gallery.fk)
    last = db.scalar(select(func.max(gallery.image_model.sort_order)).where(fk == record_id))
    image = gallery.image_model(url=url, alt=(alt or "").strip()[:300] or _default_alt(resource, record, kind))
    setattr(image, gallery.fk, record_id)
    image.sort_order = (last if last is not None else -1) + 1
    if resource == "restaurants":
        image.kind = kind
    db.add(image)
    try:
        _image_written(db, resource, record, actor_id)
    except Exception:
        delete_upload(url)
        raise
    return _gallery_result(db, resource, record_id)


def _image(db: Session, gallery: _Gallery, record_id: str, image_id: str) -> Any:
    image = db.get(gallery.image_model, image_id)
    if image is None or getattr(image, gallery.fk) != record_id:
        raise AppError("NOT_FOUND", "Image not found.", 404)
    return image


def update_image(
    db: Session, resource: str, record_id: str, image_id: str, data: AdminUpdateImageInput, actor_id: str
) -> list[dict[str, Any]]:
    gallery, record = _record(db, resource, record_id)
    image = _image(db, gallery, record_id, image_id)
    if "kind" in data.model_fields_set and resource != "restaurants":
        raise AppError("VALIDATION_FAILED", "Only restaurant images have a kind.", 422, {"kind": "Not allowed."})
    for field in data.model_fields_set:
        setattr(image, field, getattr(data, field))
    _image_written(db, resource, record, actor_id)
    return _gallery_result(db, resource, record_id)


def reorder_images(
    db: Session, resource: str, record_id: str, data: AdminReorderImagesInput, actor_id: str
) -> list[dict[str, Any]]:
    """`ids` = every image of the record in the new order; the first photo is the cover."""
    gallery, record = _record(db, resource, record_id)
    images = {image.id: image for image in _images(db, gallery, record_id)}
    if len(data.ids) != len(set(data.ids)) or set(data.ids) != set(images):
        raise AppError("IMAGE_ORDER_MISMATCH", "The order must list every image of the record exactly once.", 422)
    for index, image_id in enumerate(data.ids):
        images[image_id].sort_order = index
    _image_written(db, resource, record, actor_id)
    return _gallery_result(db, resource, record_id)


def delete_image(db: Session, resource: str, record_id: str, image_id: str, actor_id: str) -> list[dict[str, Any]]:
    """Removes the image row; an uploaded file is deleted too (catalog files under data_clean are read-only)."""
    gallery, record = _record(db, resource, record_id)
    image = _image(db, gallery, record_id, image_id)
    url = image.url
    db.delete(image)
    db.flush()
    for index, rest in enumerate(_images(db, gallery, record_id)):
        rest.sort_order = index
    _image_written(db, resource, record, actor_id)
    still_used = db.scalar(select(func.count()).select_from(gallery.image_model).where(gallery.image_model.url == url))
    if not still_used:
        delete_upload(url)
    return _gallery_result(db, resource, record_id)
