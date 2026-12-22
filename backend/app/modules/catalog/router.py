from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import AppError
from app.core.responses import ok
from app.core.security import Session as AuthSession
from app.core.session import current_session
from app.models import ReviewStatus
from app.modules.favorites import is_favorite
from app.modules.reviews import find_own_review

from .schemas import MapQuery, RestaurantListQuery, ReviewListQuery
from .service import (
    get_restaurant_by_slug_or_id,
    get_restaurant_menu,
    list_catalog_restaurants,
    list_map_restaurants,
    list_restaurant_reviews,
    list_restaurants,
)

router = APIRouter(tags=["catalog"])


def _not_found() -> AppError:
    return AppError("NOT_FOUND", "Restaurant not found.", 404)


@router.get("/restaurants")
def get_restaurants(query: Annotated[RestaurantListQuery, Query()], db: Session = Depends(get_db)) -> JSONResponse:
    return ok(list_restaurants(db, query))


@router.get("/restaurants/catalog")
def get_catalog(db: Session = Depends(get_db)) -> JSONResponse:
    return ok(list_catalog_restaurants(db))


@router.get("/restaurants/map")
def get_map_restaurants(query: Annotated[MapQuery, Query()], db: Session = Depends(get_db)) -> JSONResponse:
    return ok(list_map_restaurants(db, query.limit))


@router.get("/restaurants/{id_or_slug}")
def get_restaurant(
    id_or_slug: str,
    db: Session = Depends(get_db),
    session: AuthSession | None = Depends(current_session),
) -> JSONResponse:
    restaurant = get_restaurant_by_slug_or_id(db, id_or_slug)
    if restaurant is None:
        raise _not_found()
    viewer = {"isFavorite": False, "ownReview": None}
    if session is not None:
        # A guest without a row simply has no favorite/review: both lookups return nothing.
        viewer = {
            "isFavorite": is_favorite(db, session.user_id, restaurant["id"]),
            "ownReview": find_own_review(db, session.user_id, restaurant["id"]),
        }
    return ok({**restaurant, "viewer": viewer})


@router.get("/restaurants/{id_or_slug}/menu")
def get_menu(id_or_slug: str, db: Session = Depends(get_db)) -> JSONResponse:
    menu = get_restaurant_menu(db, id_or_slug)
    if menu is None:
        raise _not_found()
    return ok(menu)


@router.get("/restaurants/{id_or_slug}/reviews")
def get_reviews(
    id_or_slug: str, query: Annotated[ReviewListQuery, Query()], db: Session = Depends(get_db)
) -> JSONResponse:
    # Public listing: only published reviews, whatever `status` says (validated but overridden, as in the TS route).
    result = list_restaurant_reviews(db, id_or_slug, query.model_copy(update={"status": ReviewStatus.PUBLISHED}))
    if result is None:
        raise _not_found()
    return ok(result)
