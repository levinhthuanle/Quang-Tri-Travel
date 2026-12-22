"""/admin/* — port of src/app/api/admin/**/route.ts @ 33cca9a.

Roles: dashboard, restaurants, users and areas are ADMIN only; reviews and enums are ADMIN or MODERATOR.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.responses import ok
from app.core.session import Actor, require_account

from . import service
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
    body: AdminCreateRestaurantInput, _: Actor = Depends(admin_only), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(service.create_admin_restaurant(db, body), 201)


@router.patch("/restaurants/{restaurant_id}")
def update_restaurant(
    restaurant_id: str,
    body: AdminUpdateRestaurantInput,
    _: Actor = Depends(admin_only),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(service.update_admin_restaurant(db, restaurant_id, body))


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
