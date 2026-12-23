"""The chat loop: one user turn = up to N model calls with read-only tools in between, streamed to the browser as
Server-Sent Events (contract: specs/007 assistant API, events conversation/status/text/sources/itinerary/done/error).

The loop is manual (we own it): tools run only when `stop_reason == "tool_use"`, every tool_use gets exactly one
tool_result (all in one user message), invalid tool input becomes an error result, and the whole turn is stored
append-only exactly as the API returned it (thinking and tool blocks included) so later turns replay it unchanged.
"""

from __future__ import annotations

import copy
import json
import logging
import time
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import AssistantConversation
from app.modules.recommendations import VIETNAM_TZ

from . import service
from .llm import LLMProvider, ProviderError
from .prompt import SYSTEM_PROMPT
from .tools import TOOLS, ToolContext, execute_tool

logger = logging.getLogger("app.assistant")

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
REFUSAL_TEXT = {
    "vi": "Xin lỗi, mình không hỗ trợ được yêu cầu này. Mình có thể giúp bạn tìm địa điểm, quán ăn, chỗ nghỉ hoặc "
    "lên lịch trình ở Quảng Trị.",
    "en": "Sorry, I can't help with that request. I can help you find places, food and stays, or plan a trip in "
    "Quảng Trị.",
}
TOOL_LIMIT_TEXT = "Tool call limit reached for this message. Answer now with the information you already have."
PROVIDER_ERROR_TEXT = {
    "vi": "Trợ lý đang gặp sự cố khi kết nối mô hình, bạn thử lại sau ít phút nhé.",
    "en": "The assistant could not reach the language model. Please try again in a few minutes.",
}


def sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def context_block(locale: str, now: datetime | None = None) -> dict[str, Any]:
    local = (now or datetime.now(UTC)).astimezone(VIETNAM_TZ)
    language = "English" if locale == "en" else "Vietnamese"
    return {
        "type": "text",
        "text": f"<context>Interface locale: {locale} ({language}). Today: {local.date().isoformat()} "
        f"({WEEKDAYS[local.weekday()]}), Vietnam time {local.strftime('%H:%M')}.</context>",
    }


# --- stream accumulation --------------------------------------------------------------------------------------------


@dataclass
class ModelMessage:
    content: list[dict[str, Any]] = field(default_factory=list)
    stop_reason: str | None = None
    usage: dict[str, int] = field(default_factory=dict)
    invalid_tool_ids: set[str] = field(default_factory=set)
    cited_sources: list[str] = field(default_factory=list)

    @property
    def text(self) -> str:
        return "".join(block.get("text", "") for block in self.content if block.get("type") == "text")

    def tool_uses(self) -> list[dict[str, Any]]:
        return [block for block in self.content if block.get("type") == "tool_use"]


def _clean_block(block: dict[str, Any], partial_json: str) -> tuple[dict[str, Any], bool]:
    """Turn a streamed block into a replayable content block. Returns (block, input_was_valid)."""
    kind = block.get("type")
    if kind == "text":
        cleaned = {"type": "text", "text": block.get("text", "")}
        if block.get("citations"):
            cleaned["citations"] = block["citations"]
        return cleaned, True
    if kind == "tool_use":
        try:
            parsed = json.loads(partial_json) if partial_json.strip() else block.get("input") or {}
            valid = isinstance(parsed, dict)
        except json.JSONDecodeError:
            parsed, valid = {}, False
        return {"type": "tool_use", "id": block["id"], "name": block["name"], "input": parsed}, valid
    if kind == "thinking":
        return {
            "type": "thinking",
            "thinking": block.get("thinking", ""),
            "signature": block.get("signature", ""),
        }, True
    return {key: value for key, value in block.items() if value is not None}, True


def consume(events: Iterator[dict[str, Any]], message: ModelMessage) -> Iterator[str]:
    """Accumulate one streamed model message into `message`, yielding text deltas as they arrive."""
    blocks: dict[int, dict[str, Any]] = {}
    partial: dict[int, str] = {}
    for event in events:
        kind = event.get("type")
        if kind == "message_start":
            message.usage.update({k: v for k, v in event["message"].get("usage", {}).items() if isinstance(v, int)})
        elif kind == "content_block_start":
            index = event["index"]
            blocks[index] = dict(event["content_block"])
            if blocks[index].get("type") == "text":
                blocks[index]["citations"] = list(blocks[index].get("citations") or [])
            partial[index] = ""
        elif kind == "content_block_delta":
            index, delta = event["index"], event["delta"]
            block = blocks.setdefault(index, {"type": "text", "text": "", "citations": []})
            dtype = delta.get("type")
            if dtype == "text_delta":
                block["text"] = block.get("text", "") + delta["text"]
                yield delta["text"]
            elif dtype == "input_json_delta":
                partial[index] = partial.get(index, "") + delta.get("partial_json", "")
            elif dtype == "thinking_delta":
                block["thinking"] = block.get("thinking", "") + delta.get("thinking", "")
            elif dtype == "signature_delta":
                block["signature"] = block.get("signature", "") + delta.get("signature", "")
            elif dtype == "citations_delta":
                citation = delta["citation"]
                block.setdefault("citations", []).append(citation)
                if citation.get("source"):
                    message.cited_sources.append(citation["source"])
        elif kind == "message_delta":
            message.stop_reason = event.get("delta", {}).get("stop_reason") or message.stop_reason
            message.usage.update({k: v for k, v in (event.get("usage") or {}).items() if isinstance(v, int)})
        elif kind == "error":
            raise ProviderError("PROVIDER_ERROR", f"Stream error: {event.get('error', {}).get('type', 'unknown')}")
    for index in sorted(blocks):
        cleaned, valid = _clean_block(blocks[index], partial.get(index, ""))
        if not valid:
            message.invalid_tool_ids.add(cleaned["id"])
        message.content.append(cleaned)


def _with_cache_breakpoint(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Copy of the history with a cache breakpoint on the last block (incremental conversation caching)."""
    if not messages:
        return messages
    last = copy.deepcopy(messages[-1])
    if isinstance(last["content"], list) and last["content"]:
        last["content"][-1]["cache_control"] = {"type": "ephemeral"}
    return [*messages[:-1], last]


def _add_usage(total: dict[str, int], usage: dict[str, int]) -> None:
    for key in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"):
        total[key] = total.get(key, 0) + int(usage.get(key, 0) or 0)


def _sources_for(ctx: ToolContext, cited: list[str], answer: str) -> list[dict[str, Any]]:
    """Cited sources (deduplicated, in citation order); without citations, retrieved records named in the answer."""
    items: dict[str, dict[str, Any]] = {}
    for source in cited:
        if source in ctx.known_sources:
            items.setdefault(source, ctx.known_sources[source])
    if not items:
        lowered = answer.lower()
        for source, item in ctx.known_sources.items():
            if item["kind"] != "area" and item["title"] and item["title"].lower() in lowered:
                items.setdefault(source, item)
    return [item for item in items.values() if item["kind"] in ("place", "restaurant", "stay")]


# --- the turn --------------------------------------------------------------------------------------------------------


@dataclass
class TurnRequest:
    actor_id: str
    conversation: AssistantConversation
    message: str
    locale: str


def run_turn(db: Session, provider: LLMProvider, request: TurnRequest) -> Iterator[str]:
    settings = get_settings()
    conversation = request.conversation
    yield sse("conversation", {"conversationId": conversation.id})

    history, turn, seq = service.history(db, conversation, settings.assistant_max_history_turns)
    user_content = [context_block(request.locale), {"type": "text", "text": request.message}]
    new_messages: list[dict[str, Any]] = [{"role": "user", "content": user_content}]
    ctx = ToolContext(
        db=db,
        actor_id=request.actor_id,
        conversation_id=conversation.id,
        locale=request.locale,
        save_draft=lambda plan, card: service.create_draft(db, request.actor_id, conversation.id, plan, card),
    )
    system = [{"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}]
    usage: dict[str, int] = {}
    answer_parts: list[str] = []
    cited: list[str] = []
    itineraries: list[dict[str, Any]] = []
    started = time.monotonic()
    tools_called: list[str] = []

    try:
        # Up to `max_tool_iterations` rounds of real tool calls, one round answered with a limit notice, then a last
        # call that must answer.
        for iteration in range(settings.assistant_max_tool_iterations + 2):
            message = ModelMessage()
            events = provider.stream(
                system=system, tools=TOOLS, messages=_with_cache_breakpoint(history + new_messages)
            )
            separator_pending = bool(answer_parts)
            for delta in consume(events, message):
                if separator_pending:
                    yield sse("text", {"delta": "\n\n"})
                    separator_pending = False
                yield sse("text", {"delta": delta})
            _add_usage(usage, message.usage)
            cited.extend(message.cited_sources)

            if message.stop_reason == "refusal":
                text = REFUSAL_TEXT.get(request.locale, REFUSAL_TEXT["vi"])
                yield sse("text", {"delta": ("\n\n" if message.text or answer_parts else "") + text})
                answer_parts.append(text)
                # A declined message is not replayed: the stored turn carries the apology only.
                new_messages.append({"role": "assistant", "content": [{"type": "text", "text": text}]})
                break
            if message.text:
                answer_parts.append(message.text)
            if message.stop_reason != "tool_use":
                content = [block for block in message.content if block["type"] != "tool_use"] or [
                    {"type": "text", "text": message.text or "…"}
                ]
                new_messages.append({"role": "assistant", "content": content})
                break

            new_messages.append({"role": "assistant", "content": message.content})
            results = []
            limit_reached = iteration >= settings.assistant_max_tool_iterations
            for call in message.tool_uses():
                tools_called.append(call["name"])
                yield sse("status", {"tool": call["name"]})
                if call["id"] in message.invalid_tool_ids:
                    content, is_error = (
                        [{"type": "text", "text": "INVALID_JSON: the tool input was not valid JSON."}],
                        True,
                    )
                elif limit_reached:
                    content, is_error = [{"type": "text", "text": TOOL_LIMIT_TEXT}], True
                else:
                    had_itinerary = ctx.itinerary
                    content, is_error = execute_tool(ctx, call["name"], call["input"])
                    if ctx.itinerary is not None and ctx.itinerary is not had_itinerary:
                        itineraries.append(ctx.itinerary)
                        yield sse("itinerary", ctx.itinerary)
                result = {"type": "tool_result", "tool_use_id": call["id"], "content": content}
                if is_error:
                    result["is_error"] = True
                results.append(result)
            new_messages.append({"role": "user", "content": results})
        else:
            # Still asking for tools after the last allowed call: close the turn with what was said.
            new_messages.append({"role": "assistant", "content": [{"type": "text", "text": "…"}]})
    except ProviderError as exc:
        logger.warning("assistant provider error code=%s detail=%s", exc.code, exc.message)
        service.record_usage(db, request.actor_id, usage=usage)
        yield sse("error", {"code": "PROVIDER_ERROR", "message": PROVIDER_ERROR_TEXT.get(request.locale, "")})
        return

    answer = "\n\n".join(answer_parts)
    sources = _sources_for(ctx, cited, answer)
    if sources:
        yield sse("sources", {"items": sources})

    display_final = {"text": answer, "sources": sources or None, "itinerary": itineraries[-1] if itineraries else None}
    items: list[tuple[str, Any, Any]] = []
    for index, item in enumerate(new_messages):
        display = None
        if index == 0:
            display = {"text": request.message}
        elif index == len(new_messages) - 1:
            display = display_final
        items.append((item["role"], item["content"], display))
    service.append_messages(db, conversation, turn, seq, items)
    service.record_usage(db, request.actor_id, usage=usage)
    logger.info(
        "assistant turn conversation=%s tools=%s input=%s output=%s cache_read=%s seconds=%.1f",
        conversation.id,
        ",".join(tools_called) or "-",
        usage.get("input_tokens", 0),
        usage.get("output_tokens", 0),
        usage.get("cache_read_input_tokens", 0),
        time.monotonic() - started,
    )
    yield sse("done", {})
