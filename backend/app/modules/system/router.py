from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.serialize import iso

from .service import is_database_reachable

router = APIRouter(tags=["system"])


@router.get("/health")
def health(db: Session = Depends(get_db)) -> JSONResponse:
    """Liveness + database probe. Top-level JSON without the envelope (used by Docker healthchecks)."""
    reachable = is_database_reachable(db)
    body = {
        "ok": reachable,
        "service": "vequangtri-api",
        "database": "reachable" if reachable else "unreachable",
        "timestamp": iso(datetime.now(UTC)),
    }
    return JSONResponse(body, status_code=200 if reachable else 503)
