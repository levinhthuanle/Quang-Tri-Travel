from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session as DbSession

from app.core.db import get_db
from app.core.responses import ok
from app.core.security import LOCALE_COOKIE_NAME, Session
from app.core.session import (
    Actor,
    clear_session_cookie,
    current_actor,
    current_session,
    safe_user,
    set_locale_cookie,
    set_session_cookie,
)
from app.models import Locale, User

from .schemas import LoginInput, RegisterInput
from .service import account_session, login, register

router = APIRouter(tags=["identity"])


def _signed_in(user: User, status: int = 200) -> JSONResponse:
    response = ok({"user": safe_user(user)}, status)
    set_session_cookie(response, account_session(user))
    # The saved language follows the account (spec 001 US2-3).
    set_locale_cookie(response, user.preferred_locale.value)
    return response


@router.post("/auth/login")
def post_login(
    body: LoginInput, session: Session | None = Depends(current_session), db: DbSession = Depends(get_db)
) -> JSONResponse:
    return _signed_in(login(db, body, session))


@router.post("/auth/register")
def post_register(
    request: Request,
    body: RegisterInput,
    session: Session | None = Depends(current_session),
    db: DbSession = Depends(get_db),
) -> JSONResponse:
    # New accounts keep the language the visitor is currently using.
    locale = Locale.en if request.cookies.get(LOCALE_COOKIE_NAME) == "en" else Locale.vi
    return _signed_in(register(db, body, session, locale), 201)


@router.post("/auth/logout")
def post_logout() -> JSONResponse:
    response = ok({"loggedOut": True})
    clear_session_cookie(response)
    return response


@router.get("/auth/me")
def get_me(actor: Actor = Depends(current_actor)) -> JSONResponse:
    return ok({"user": actor.safe_user()})
