from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.responses import ok

from .service import list_active_areas

router = APIRouter(tags=["areas"])


@router.get("/areas")
def get_areas(db: Session = Depends(get_db)) -> JSONResponse:
    """Active tourism areas (raw rows; the frontend localizes names and adds UI metadata)."""
    return ok(list_active_areas(db))
