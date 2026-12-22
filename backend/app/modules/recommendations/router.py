from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.responses import ok

from .schemas import RecommendationRequest
from .service import generate_for_request

router = APIRouter(tags=["recommendations"])


@router.post("/recommendations/generate")
def generate(body: RecommendationRequest, db: Session = Depends(get_db)) -> JSONResponse:
    return ok(generate_for_request(db, body))
