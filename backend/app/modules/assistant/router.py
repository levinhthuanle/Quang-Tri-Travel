from typing import Any

from fastapi import APIRouter, Body, Depends
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.core.responses import ok
from app.core.session import Actor, current_actor, current_session, writing_actor

from . import service
from .chat import TurnRequest, run_turn
from .llm import ProviderError, get_provider

router = APIRouter(tags=["assistant"])

MAX_MESSAGE_CHARS = 1000
SSE_HEADERS = {"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no", "Connection": "keep-alive"}


def _bad_request(message: str) -> AppError:
    return AppError("BAD_REQUEST", message, 400)


def _parse_chat_body(body: Any) -> tuple[str | None, str, str]:
    if not isinstance(body, dict):
        raise _bad_request("Expected a JSON object.")
    conversation_id = body.get("conversationId")
    if conversation_id is not None and (not isinstance(conversation_id, str) or not 1 <= len(conversation_id) <= 64):
        raise _bad_request("conversationId must be a string or null.")
    message = body.get("message")
    if not isinstance(message, str) or not message.strip():
        raise _bad_request("message is required.")
    message = message.strip()
    if len(message) > MAX_MESSAGE_CHARS:
        raise _bad_request(f"message must be at most {MAX_MESSAGE_CHARS} characters.")
    locale = body.get("locale", "vi")
    if locale not in ("vi", "en"):
        raise _bad_request('locale must be "vi" or "en".')
    return conversation_id, message, locale


def _require_enabled() -> None:
    if not get_settings().assistant_enabled:
        raise AppError("ASSISTANT_DISABLED", "Trợ lý đang tạm tắt. / The trip assistant is currently turned off.", 503)


@router.get("/assistant/status")
def status(session=Depends(current_session), db: Session = Depends(get_db)) -> JSONResponse:
    settings = get_settings()
    limit = settings.assistant_messages_per_day
    remaining = service.remaining_today(db, session.user_id) if session else limit
    return ok({"enabled": settings.assistant_enabled, "remainingToday": remaining if settings.assistant_enabled else 0})


@router.post("/assistant/chat")
def chat(
    body: Any = Body(default=None), actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)
) -> StreamingResponse:
    _require_enabled()
    conversation_id, message, locale = _parse_chat_body(body)
    service.check_limits(db, actor.id)
    try:
        provider = get_provider()
    except ProviderError as exc:
        raise AppError("PROVIDER_ERROR", "The assistant's language model is not configured.", 503) from exc
    conversation = service.open_conversation(
        db,
        actor.id,
        conversation_id,
        locale=locale,
        provider=provider.name,
        model=provider.model,
        title=message[:80],
    )
    service.record_usage(db, actor.id, messages=1)  # counted up front: a failed call still uses quota
    request = TurnRequest(actor_id=actor.id, conversation=conversation, message=message, locale=locale)
    return StreamingResponse(run_turn(db, provider, request), media_type="text/event-stream", headers=SSE_HEADERS)


@router.get("/assistant/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    view = service.conversation_view(db, actor.id, conversation_id) if actor.exists else None
    if view is None:
        raise AppError("NOT_FOUND", "Conversation not found.", 404)
    return ok(view)


@router.delete("/assistant/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)
) -> JSONResponse:
    if not actor.exists or not service.delete_conversation(db, actor.id, conversation_id):
        raise AppError("NOT_FOUND", "Conversation not found.", 404)
    return ok({"deleted": True})


@router.post("/assistant/drafts/{draft_id}/save")
def save_draft(draft_id: str, actor: Actor = Depends(writing_actor), db: Session = Depends(get_db)) -> JSONResponse:
    return ok({"tourId": service.save_draft(db, actor.id, draft_id)}, 201)
