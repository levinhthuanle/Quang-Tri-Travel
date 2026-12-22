from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.responses import ok
from app.core.security import Session as AuthSession
from app.core.session import current_session

from .service import get_home

router = APIRouter(tags=["home"])


@router.get("/home")
def home(db: Session = Depends(get_db), session: AuthSession | None = Depends(current_session)) -> JSONResponse:
    """Public dashboard; `personal` is filled only when the caller has a session."""
    return ok(get_home(db, session))
