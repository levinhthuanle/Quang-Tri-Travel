from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import AppError
from app.core.responses import ok

from .service import get_place, get_stay, list_places, list_stays

router = APIRouter(tags=["places"])


@router.get("/places")
def places(
    area: str | None = Query(None, max_length=80),
    q: str | None = Query(None, max_length=100),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(list_places(db, area=area, q=q))


@router.get("/places/{slug}")
def place(slug: str, db: Session = Depends(get_db)) -> JSONResponse:
    found = get_place(db, slug)
    if found is None:
        raise AppError("NOT_FOUND", "Place not found.", 404)
    return ok(found)


@router.get("/stays")
def stays(
    area: str | None = Query(None, max_length=80),
    q: str | None = Query(None, max_length=100),
    db: Session = Depends(get_db),
) -> JSONResponse:
    return ok(list_stays(db, area=area, q=q))


@router.get("/stays/{slug}")
def stay(slug: str, db: Session = Depends(get_db)) -> JSONResponse:
    found = get_stay(db, slug)
    if found is None:
        raise AppError("NOT_FOUND", "Stay not found.", 404)
    return ok(found)
