from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session as DbSession

from app.core.db import get_db
from app.core.responses import ok
from app.core.session import Actor, safe_user, set_locale_cookie, set_session_cookie, writing_actor

from .schemas import UpdateProfileInput
from .service import update_profile

router = APIRouter(tags=["profile"])


@router.patch("/profile")
def patch_profile(
    body: UpdateProfileInput, actor: Actor = Depends(writing_actor), db: DbSession = Depends(get_db)
) -> JSONResponse:
    result = update_profile(db, actor.id, body)
    response = ok({"user": safe_user(result.user)})
    if result.refreshed_session is not None:
        set_session_cookie(response, result.refreshed_session)
    if body.preferred_locale is not None:
        set_locale_cookie(response, body.preferred_locale)
    return response
