"""Storage and limits of the trip assistant: conversations (append-only Messages API history), drafts, usage counters,
rate limits and retention."""

from __future__ import annotations

import time
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import AssistantConversation, AssistantDraft, AssistantMessage, AssistantUsage
from app.models.entities import utcnow
from app.modules.itineraries import save_planned_trip
from app.modules.recommendations import VIETNAM_TZ

PURGE_INTERVAL_SECONDS = 3600
_last_purge = 0.0


def vietnam_today() -> date:
    return datetime.now(UTC).astimezone(VIETNAM_TZ).date()


# --- limits -----------------------------------------------------------------------------------------------------------


def messages_today(db: Session, actor_id: str) -> int:
    usage = db.get(AssistantUsage, (vietnam_today(), actor_id))
    return usage.messages if usage else 0


def remaining_today(db: Session, actor_id: str) -> int:
    return max(0, get_settings().assistant_messages_per_day - messages_today(db, actor_id))


def check_limits(db: Session, actor_id: str) -> None:
    """Per-actor daily limit, then the site-wide daily and monthly caps (spend protection)."""
    settings = get_settings()
    today = vietnam_today()
    if messages_today(db, actor_id) >= settings.assistant_messages_per_day:
        raise AppError(
            "RATE_LIMITED",
            "Bạn đã dùng hết lượt hỏi trợ lý hôm nay, hãy quay lại vào ngày mai. / "
            "You have reached today's assistant limit; please come back tomorrow.",
            429,
        )
    site_today = db.scalar(
        select(func.coalesce(func.sum(AssistantUsage.messages), 0)).where(AssistantUsage.day == today)
    )
    month_start = today.replace(day=1)
    site_month = db.scalar(
        select(func.coalesce(func.sum(AssistantUsage.messages), 0)).where(AssistantUsage.day >= month_start)
    )
    if site_today >= settings.assistant_global_messages_per_day or site_month >= (
        settings.assistant_global_messages_per_month
    ):
        raise AppError(
            "RATE_LIMITED",
            "Trợ lý đang tạm nghỉ vì quá nhiều lượt hỏi, hãy thử lại sau. / "
            "The assistant is taking a break (too many requests); please try again later.",
            429,
        )


def record_usage(db: Session, actor_id: str, *, messages: int = 0, usage: dict[str, int] | None = None) -> None:
    usage = usage or {}
    values = {
        "messages": messages,
        "input_tokens": usage.get("input_tokens", 0),
        "output_tokens": usage.get("output_tokens", 0),
        "cache_read_tokens": usage.get("cache_read_input_tokens", 0),
    }
    table = AssistantUsage.__table__
    statement = insert(table).values(
        day=vietnam_today(),
        actorId=actor_id,
        messages=values["messages"],
        inputTokens=values["input_tokens"],
        outputTokens=values["output_tokens"],
        cacheReadTokens=values["cache_read_tokens"],
        updatedAt=utcnow(),
    )
    statement = statement.on_conflict_do_update(
        index_elements=[table.c.day, table.c.actorId],
        set_={
            "messages": table.c.messages + statement.excluded.messages,
            "inputTokens": table.c.inputTokens + statement.excluded.inputTokens,
            "outputTokens": table.c.outputTokens + statement.excluded.outputTokens,
            "cacheReadTokens": table.c.cacheReadTokens + statement.excluded.cacheReadTokens,
            "updatedAt": statement.excluded.updatedAt,
        },
    )
    db.execute(statement)
    db.commit()


# --- conversations ----------------------------------------------------------------------------------------------------


def _own_conversation(db: Session, actor_id: str, conversation_id: str) -> AssistantConversation | None:
    return db.scalar(
        select(AssistantConversation).where(
            AssistantConversation.id == conversation_id, AssistantConversation.user_id == actor_id
        )
    )


def open_conversation(
    db: Session, actor_id: str, conversation_id: str | None, *, locale: str, provider: str, model: str, title: str
) -> AssistantConversation:
    if conversation_id:
        conversation = _own_conversation(db, actor_id, conversation_id)
        if conversation is None:
            raise AppError("NOT_FOUND", "Conversation not found.", 404)
        return conversation
    maybe_purge(db)
    conversation = AssistantConversation(user_id=actor_id, locale=locale, provider=provider, model=model, title=title)
    db.add(conversation)
    db.commit()
    return conversation


def history(db: Session, conversation: AssistantConversation, max_turns: int) -> tuple[list[dict[str, Any]], int, int]:
    """(API messages of the last `max_turns` turns, next turn number, next seq). Older turns stay stored."""
    rows = db.scalars(
        select(AssistantMessage)
        .where(AssistantMessage.conversation_id == conversation.id)
        .order_by(AssistantMessage.seq)
    ).all()
    if not rows:
        return [], 1, 1
    last_turn = rows[-1].turn
    first_kept = last_turn - max_turns + 1
    messages = [{"role": row.role, "content": row.content} for row in rows if row.turn >= first_kept]
    return messages, last_turn + 1, rows[-1].seq + 1


def append_messages(
    db: Session, conversation: AssistantConversation, turn: int, seq: int, items: list[tuple[str, Any, Any]]
) -> None:
    """Store a whole turn at once: [(role, content blocks, display or None), ...]."""
    for offset, (role, content, display) in enumerate(items):
        db.add(
            AssistantMessage(
                conversation_id=conversation.id,
                seq=seq + offset,
                turn=turn,
                role=role,
                content=content,
                display=display,
            )
        )
    conversation.updated_at = utcnow()
    db.commit()


def conversation_view(db: Session, actor_id: str, conversation_id: str) -> dict[str, Any] | None:
    conversation = _own_conversation(db, actor_id, conversation_id)
    if conversation is None:
        return None
    rows = db.scalars(
        select(AssistantMessage)
        .where(AssistantMessage.conversation_id == conversation.id, AssistantMessage.display.is_not(None))
        .order_by(AssistantMessage.seq)
    )
    messages = []
    for row in rows:
        if not row.display:  # JSON null (rows written before none_as_null)
            continue
        item: dict[str, Any] = {"role": row.role, "text": row.display.get("text", "")}
        if row.display.get("sources"):
            item["sources"] = row.display["sources"]
        if row.display.get("itinerary"):
            item["itinerary"] = row.display["itinerary"]
        messages.append(item)
    return {"conversationId": conversation.id, "title": conversation.title, "messages": messages}


def delete_conversation(db: Session, actor_id: str, conversation_id: str) -> bool:
    conversation = _own_conversation(db, actor_id, conversation_id)
    if conversation is None:
        return False
    db.delete(conversation)
    db.commit()
    return True


# --- drafts -----------------------------------------------------------------------------------------------------------


def create_draft(db: Session, actor_id: str, conversation_id: str, plan: dict[str, Any], card: dict[str, Any]) -> str:
    draft = AssistantDraft(user_id=actor_id, conversation_id=conversation_id, plan=plan, card=card)
    db.add(draft)
    db.flush()
    draft.card = {**card, "draftId": draft.id}
    db.commit()
    return draft.id


def save_draft(db: Session, actor_id: str, draft_id: str) -> str:
    """Create a saved tour from the server-side draft (never from client data). Saving twice returns the same tour."""
    draft = db.scalar(select(AssistantDraft).where(AssistantDraft.id == draft_id, AssistantDraft.user_id == actor_id))
    if draft is None:
        raise AppError("NOT_FOUND", "Draft not found.", 404)
    if draft.saved_tour_id:
        return draft.saved_tour_id
    plan = {**draft.plan, "startAt": datetime.fromisoformat(draft.plan["startAt"])}
    tour = save_planned_trip(db, actor_id, plan)
    draft.saved_tour_id = tour["id"]
    db.commit()
    return tour["id"]


# --- retention --------------------------------------------------------------------------------------------------------


def purge_expired(db: Session, days: int | None = None) -> int:
    """Delete conversations idle for more than `days` (default: ASSISTANT_RETENTION_DAYS), with their messages and
    unsaved drafts (cascade), plus orphan drafts and usage rows older than a year."""
    days = days if days is not None else get_settings().assistant_retention_days
    cutoff = utcnow() - timedelta(days=days)
    result = db.execute(delete(AssistantConversation).where(AssistantConversation.updated_at < cutoff))
    db.execute(
        delete(AssistantDraft).where(AssistantDraft.conversation_id.is_(None), AssistantDraft.created_at < cutoff)
    )
    db.execute(delete(AssistantUsage).where(AssistantUsage.day < vietnam_today() - timedelta(days=366)))
    db.commit()
    return result.rowcount or 0


def maybe_purge(db: Session) -> None:
    """Cheap opportunistic cleanup: at most once per hour per process, when a conversation starts."""
    global _last_purge
    now = time.monotonic()
    if now - _last_purge < PURGE_INTERVAL_SECONDS:
        return
    _last_purge = now
    purge_expired(db)
