from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.responses import ok
from app.core.session import Actor, current_actor, writing_actor

from .schemas import FavoriteInput
from .service import add_favorite, list_favorites, remove_favorite

router = APIRouter(tags=["favorites"])


@router.get("/favorites")
def get_favorites(actor: Actor = Depends(current_actor), db: Session = Depends(get_db)) -> JSONResponse:
    # A guest without a row has nothing saved yet; reading never creates the row (spec 008 FR-011).
    return ok(list_favorites(db, actor.id) if actor.exists else [])


@router.post("/favorites")
def post_favorite(
    body: FavoriteInput, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(add_favorite(db, actor.id, body.restaurant_id), 201)


@router.delete("/favorites/{restaurant_id}")
def delete_favorite(
    restaurant_id: str, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    remove_favorite(db, actor.id, restaurant_id)
    return ok({"deleted": True})
