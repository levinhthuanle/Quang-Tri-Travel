from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.responses import ok
from app.core.session import Actor, writing_actor

from .schemas import ReviewInput
from .service import create_or_update_review, delete_own_review, update_own_review

router = APIRouter(tags=["reviews"])

# GET /restaurants/{idOrSlug}/reviews belongs to the catalog module.


@router.post("/restaurants/{id_or_slug}/reviews")
def post_review(
    id_or_slug: str, body: ReviewInput, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(create_or_update_review(db, actor.id, id_or_slug, body), 201)


@router.patch("/reviews/{review_id}")
def patch_review(
    review_id: str, body: ReviewInput, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    return ok(update_own_review(db, actor.id, review_id, body))


@router.delete("/reviews/{review_id}")
def remove_review(review_id: str, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)) -> JSONResponse:
    delete_own_review(db, actor.id, review_id)
    return ok({"deleted": True})
