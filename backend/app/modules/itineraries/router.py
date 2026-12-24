from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import AppError
from app.core.responses import ok
from app.core.session import Actor, current_actor, writing_actor
from app.modules.recommendations import RecommendationRequest, generate_for_request

from .schemas import CreateFoodTour, UpdateFoodTourPlan
from .service import (
    clone_user_food_tour,
    delete_user_food_tour,
    generate_and_save_food_tour,
    get_user_food_tour,
    list_user_food_tours,
    update_user_food_tour_plan,
)

router = APIRouter(tags=["itineraries"])


def _not_found() -> AppError:
    return AppError("NOT_FOUND", "Trip not found.", 404)


@router.get("/food-tours")
def list_tours(actor: Actor = Depends(current_actor), db: Session = Depends(get_db)) -> JSONResponse:
    return ok(list_user_food_tours(db, actor.id) if actor.exists else [])


@router.post("/food-tours")
def create_tour(
    body: CreateFoodTour, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    saved = generate_and_save_food_tour(db, actor.id, body)
    if saved["tour"] is None:
        if "AREA_HAS_NO_STOPS" in saved["result"]["warningCodes"]:
            raise AppError("AREA_HAS_NO_STOPS", "No restaurants or tourist places in or near this area yet.", 422)
        raise AppError("NO_MATCHING_RESTAURANTS", "No eligible restaurants matched the constraints.", 422)
    return ok(saved, 201)


@router.post("/food-tours/generate")
def preview_tour(body: RecommendationRequest, db: Session = Depends(get_db)) -> JSONResponse:
    """Preview only: nothing is saved (src/app/api/food-tours/generate/route.ts)."""
    return ok(generate_for_request(db, body))


@router.get("/food-tours/{tour_id}")
def get_tour(tour_id: str, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)) -> JSONResponse:
    tour = get_user_food_tour(db, actor.id, tour_id) if actor.exists else None
    if tour is None:
        raise _not_found()
    return ok(tour)


@router.patch("/food-tours/{tour_id}")
def update_tour(
    tour_id: str, body: UpdateFoodTourPlan, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    tour = update_user_food_tour_plan(db, actor.id, tour_id, body)
    if tour is None:
        raise _not_found()
    return ok(tour)


@router.delete("/food-tours/{tour_id}")
def delete_tour(tour_id: str, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)) -> JSONResponse:
    if not delete_user_food_tour(db, actor.id, tour_id):
        raise _not_found()
    return ok({"deleted": True})


@router.post("/food-tours/{tour_id}/clone")
def clone_tour(tour_id: str, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)) -> JSONResponse:
    tour = clone_user_food_tour(db, actor.id, tour_id)
    if tour is None:
        raise _not_found()
    return ok(tour, 201)
