"""/admin/* — port of src/app/api/admin/**/route.ts @ 33cca9a, plus the content admin (places, stays, areas, image
galleries; 2026-12-23).

Bulk review (2026-12-24): `POST /admin/{places|restaurants|stays}/bulk` publishes, hides or approves many records
(`content.bulk_update`).

Roles: dashboard, restaurants, users, areas and all content management are ADMIN only; reviews and enums are ADMIN or
MODERATOR.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.core.responses import ok
from app.core.session import Actor, require_account

from . import content, service
from .content_schemas import (
    AdminBulkInput,
    AdminCreatePlaceInput,
    AdminCreateStayInput,
    AdminReorderImagesInput,
    AdminUpdateAreaInput,
    AdminUpdateImageInput,
    AdminUpdatePlaceInput,
    AdminUpdateStayInput,
    ContentListQuery,
    ImageKind,
    ImageResource,
)
from .schemas import (
    AdminCreateRestaurantInput,
    AdminListQuery,
    AdminModerateReviewInput,
    AdminReviewListQuery,
    AdminUpdateRestaurantInput,
    AdminUpdateUserInput,
)

router = APIRouter(prefix="/admin", tags=["admin"])

admin_only = require_account("ADMIN")
staff = require_account("ADMIN", "MODERATOR")


@router.get("/dashboard")
def dashboard(_: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(service.get_admin_dashboard(db))


@router.get("/restaurants")
def list_restaurants(
    query: Annotated[AdminListQuery, Query()], _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.list_admin_restaurants(db, query))


@router.post("/restaurants")
def create_restaurant(
    body: AdminCreateRestaurantInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.create_admin_restaurant(db, body, actor.id), 201)


@router.post("/restaurants/bulk")
def bulk_restaurants(
    body: AdminBulkInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.bulk_update(db, "restaurants", body, actor.id))


@router.get("/restaurants/{restaurant_id}")
def get_restaurant(restaurant_id: str, _: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(service.get_admin_restaurant(db, restaurant_id))


@router.patch("/restaurants/{restaurant_id}")
def update_restaurant(
    restaurant_id: str,
    body: AdminUpdateRestaurantInput,
    actor: Actor = Depends(admin_only),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(service.update_admin_restaurant(db, restaurant_id, body, actor.id))


@router.delete("/restaurants/{restaurant_id}")
def delete_restaurant(
    restaurant_id: str, _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.delete_admin_restaurant(db, restaurant_id))


@router.get("/users")
def list_users(
    query: Annotated[AdminListQuery, Query()], _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.list_admin_users(db, query))


@router.patch("/users/{user_id}")
def update_user(
    user_id: str, body: AdminUpdateUserInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.update_admin_user(db, user_id, body, actor.id))


@router.get("/reviews")
def list_reviews(
    query: Annotated[AdminReviewListQuery, Query()], _: Actor = Depends(staff), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.list_admin_reviews(db, query))


@router.patch("/reviews/{review_id}")
def moderate_review(
    review_id: str, body: AdminModerateReviewInput, actor: Actor = Depends(staff), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.moderate_admin_review(db, review_id, body, actor.id))


@router.get("/areas")
def list_areas(_: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(service.list_admin_area_options(db))


@router.get("/enums")
def enums(_: Actor = Depends(staff)) -> JSONResponse:
    return ok(service.ADMIN_ENUMS)


@router.get("/areas/{area_id}")
def get_area(area_id: str, _: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(content.get_admin_area(db, area_id))


@router.patch("/areas/{area_id}")
def update_area(
    area_id: str, body: AdminUpdateAreaInput, _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.update_admin_area(db, area_id, body))


# ---------------------------------------------------------------- places & stays (soft delete: isActive=false)


@router.get("/places")
def list_places(
    query: Annotated[ContentListQuery, Query()], _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.list_admin_places(db, query))


@router.post("/places")
def create_place(
    body: AdminCreatePlaceInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.create_admin_place(db, body, actor.id), 201)


@router.post("/places/bulk")
def bulk_places(
    body: AdminBulkInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.bulk_update(db, "places", body, actor.id))


@router.get("/places/{place_id}")
def get_place(place_id: str, _: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(content.get_admin_place(db, place_id))


@router.patch("/places/{place_id}")
def update_place(
    place_id: str, body: AdminUpdatePlaceInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.update_admin_place(db, place_id, body, actor.id))


@router.get("/stays")
def list_stays(
    query: Annotated[ContentListQuery, Query()], _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.list_admin_stays(db, query))


@router.post("/stays")
def create_stay(
    body: AdminCreateStayInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.create_admin_stay(db, body, actor.id), 201)


@router.post("/stays/bulk")
def bulk_stays(body: AdminBulkInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(content.bulk_update(db, "stays", body, actor.id))


@router.get("/stays/{stay_id}")
def get_stay(stay_id: str, _: Actor = Depends(admin_only), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(content.get_admin_stay(db, stay_id))


@router.patch("/stays/{stay_id}")
def update_stay(
    stay_id: str, body: AdminUpdateStayInput, actor: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.update_admin_stay(db, stay_id, body, actor.id))


# ---------------------------------------------------------------- image galleries (places, stays, restaurants)

UPLOAD_TYPES = {"image/jpeg", "image/png", "image/webp"}


async def _read_upload(request: Request) -> bytes:
    """The request body is the raw image (Content-Type image/jpeg|png|webp); read with a hard size cap."""
    content_type = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
    if content_type not in UPLOAD_TYPES:
        raise AppError("INVALID_IMAGE", "Only JPEG, PNG and WebP images are accepted.", 415)
    limit = get_settings().upload_max_bytes
    too_large = AppError("IMAGE_TOO_LARGE", f"Images must be at most {limit // (1024 * 1024)} MB.", 413)
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > limit:
        raise too_large
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > limit:
            raise too_large
        chunks.append(chunk)
    return b"".join(chunks)


@router.get("/{resource}/{record_id}/images")
def list_images(
    resource: ImageResource, record_id: str, _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(content.list_images(db, resource, record_id))


@router.post("/{resource}/{record_id}/images")
async def upload_image(
    resource: ImageResource,
    record_id: str,
    request: Request,
    alt: Annotated[str | None, Query(max_length=300)] = None,
    kind: ImageKind = "photo",
    actor: Actor = Depends(admin_only),
    db: Session = Depends(get_db),
) -> JSONResponse:
    """Upload one photo: `POST /api/admin/places/{id}/images?alt=...` with the image file as the request body.
    Answers the record's whole gallery (new image last)."""
    data = await _read_upload(request)
    # Pillow + the sync DB session run off the event loop.
    gallery = await run_in_threadpool(content.add_image, db, resource, record_id, data, alt, kind, actor.id)
    return ok(gallery, 201)


@router.put("/{resource}/{record_id}/images/order")
def reorder_images(
    resource: ImageResource,
    record_id: str,
    body: AdminReorderImagesInput,
    actor: Actor = Depends(admin_only),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(content.reorder_images(db, resource, record_id, body, actor.id))


@router.patch("/{resource}/{record_id}/images/{image_id}")
def update_image(
    resource: ImageResource,
    record_id: str,
    image_id: str,
    body: AdminUpdateImageInput,
    actor: Actor = Depends(admin_only),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(content.update_image(db, resource, record_id, image_id, body, actor.id))


@router.delete("/{resource}/{record_id}/images/{image_id}")
def delete_image(
    resource: ImageResource,
    record_id: str,
    image_id: str,
    actor: Actor = Depends(admin_only),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(content.delete_image(db, resource, record_id, image_id, actor.id))
