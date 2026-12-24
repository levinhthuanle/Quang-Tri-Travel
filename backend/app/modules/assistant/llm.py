"""LLM providers for the trip assistant. Each provider streams Anthropic Messages API stream events as plain dicts
(`message_start`, `content_block_start`, `content_block_delta`, `content_block_stop`, `message_delta`,
`message_stop`), so the chat loop does not care where the model runs.

- `anthropic`  (production): official SDK, `ANTHROPIC_API_KEY`. Beta messages endpoint for server-side refusal
  fallbacks (`fallbacks="default"`), explicit `output_config.effort`, adaptive thinking (the model default).
- `sap_aicore` (local testing): SAP AI Core (Generative AI Hub) Bedrock proxy, `AICORE_SERVICE_KEY`.

Requests never carry a forced `tool_choice` (auto only), an assistant prefill, `budget_tokens` or sampling params.
"""

from __future__ import annotations

import json
import logging
import os
from collections.abc import Iterator
from functools import lru_cache
from typing import Any, Protocol

from app.core.config import Settings, get_settings

logger = logging.getLogger("app.assistant")

FALLBACK_BETA = "server-side-fallback-2026-07-01"


class ProviderError(Exception):
    """The model call failed. `code` is one of PROVIDER_ERROR / PROVIDER_BUSY / PROVIDER_CONFIG (logged only; the
    client always sees PROVIDER_ERROR)."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class LLMProvider(Protocol):
    name: str
    model: str

    def stream(
        self, *, system: list[dict[str, Any]], tools: list[dict[str, Any]], messages: list[dict[str, Any]]
    ) -> Iterator[dict[str, Any]]: ...


# --- Anthropic (production) ---------------------------------------------------------------------------------------


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, settings: Settings, client: Any = None):
        self.model = settings.assistant_model
        self.max_tokens = settings.assistant_max_tokens
        self.effort = settings.assistant_effort
        if client is None:
            import anthropic

            try:
                client = anthropic.Anthropic()  # ANTHROPIC_API_KEY (or another SDK credential source)
            except anthropic.AnthropicError as exc:
                raise ProviderError("PROVIDER_CONFIG", "Anthropic client unavailable (no credentials?).") from exc
        self.client = client

    def stream(
        self, *, system: list[dict[str, Any]], tools: list[dict[str, Any]], messages: list[dict[str, Any]]
    ) -> Iterator[dict[str, Any]]:
        import anthropic

        # Streamed tool inputs arrive as they are generated; the chat loop validates every input before running it.
        streamed_tools = [{**tool, "eager_input_streaming": True} for tool in tools]
        try:
            events = self.client.beta.messages.create(
                model=self.model,
                max_tokens=self.max_tokens,
                system=system,
                tools=streamed_tools,
                tool_choice={"type": "auto"},
                messages=messages,
                output_config={"effort": self.effort},
                betas=[FALLBACK_BETA],
                fallbacks="default",
                stream=True,
            )
            for event in events:
                yield event.to_dict() if hasattr(event, "to_dict") else dict(event)
        except anthropic.RateLimitError as exc:
            raise ProviderError("PROVIDER_BUSY", f"Rate limited by the model provider: {exc.message}") from exc
        except anthropic.AuthenticationError as exc:
            raise ProviderError("PROVIDER_CONFIG", "Model provider rejected the credentials.") from exc
        except anthropic.PermissionDeniedError as exc:
            raise ProviderError("PROVIDER_CONFIG", f"Model provider denied the request: {exc.message}") from exc
        except anthropic.BadRequestError as exc:
            raise ProviderError("PROVIDER_ERROR", f"Model provider rejected the request: {exc.message}") from exc
        except anthropic.APIStatusError as exc:
            code = "PROVIDER_BUSY" if exc.status_code >= 500 else "PROVIDER_ERROR"
            raise ProviderError(code, f"Model provider error ({exc.status_code}).") from exc
        except anthropic.APIConnectionError as exc:
            raise ProviderError("PROVIDER_BUSY", "Could not reach the model provider.") from exc
        except anthropic.AnthropicError as exc:  # e.g. no credentials configured
            raise ProviderError("PROVIDER_CONFIG", f"Anthropic client error: {type(exc).__name__}") from exc


# --- SAP AI Core (local testing) ----------------------------------------------------------------------------------


@lru_cache(maxsize=4)
def _aicore_client(model: str) -> Any:
    from gen_ai_hub.proxy.native.amazon.clients import Session

    return Session().client(model_name=model)


class SapAiCoreProvider:
    """Claude on SAP AI Core through the Generative AI Hub Bedrock client (`invoke_model_with_response_stream`).
    The body is the Anthropic Messages request in Bedrock form (`anthropic_version`, no `model`)."""

    name = "sap_aicore"

    def __init__(self, settings: Settings, client: Any = None):
        self.model = settings.assistant_model
        self.max_tokens = settings.assistant_max_tokens
        if client is None:
            # The SDK reads its credentials from the environment; backend/.env is loaded by Settings only.
            if settings.aicore_service_key:
                os.environ.setdefault("AICORE_SERVICE_KEY", settings.aicore_service_key.get_secret_value())
            os.environ.setdefault("AICORE_RESOURCE_GROUP", settings.aicore_resource_group)
            try:
                client = _aicore_client(self.model)
            except Exception as exc:  # noqa: BLE001 - SDK raises plain exceptions for missing deployments/keys
                raise ProviderError("PROVIDER_CONFIG", f"SAP AI Core client unavailable: {type(exc).__name__}") from exc
        self.client = client

    def stream(
        self, *, system: list[dict[str, Any]], tools: list[dict[str, Any]], messages: list[dict[str, Any]]
    ) -> Iterator[dict[str, Any]]:
        body = {
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": self.max_tokens,
            "system": system,
            "tools": tools,
            "tool_choice": {"type": "auto"},
            "messages": messages,
        }
        try:
            response = self.client.invoke_model_with_response_stream(body=json.dumps(body, ensure_ascii=False))
            for event in response["body"]:
                chunk = event.get("chunk")
                if chunk is None:  # Bedrock reports stream errors as non-chunk events
                    raise ProviderError("PROVIDER_ERROR", f"Model stream error: {', '.join(event)}")
                yield json.loads(chunk["bytes"])
        except ProviderError:
            raise
        except Exception as exc:  # noqa: BLE001 - botocore ClientError / connection errors
            status = getattr(exc, "response", {}).get("ResponseMetadata", {}).get("HTTPStatusCode")
            code = "PROVIDER_BUSY" if status in (429, 500, 502, 503, 504) else "PROVIDER_ERROR"
            message = getattr(exc, "response", {}).get("Error", {}).get("Message") or type(exc).__name__
            raise ProviderError(code, f"SAP AI Core error ({status}): {message}") from exc


_provider_override: LLMProvider | None = None


def set_provider_override(provider: LLMProvider | None) -> None:
    """Tests: replace the configured provider with a fake (None restores the default)."""
    global _provider_override
    _provider_override = provider


def get_provider() -> LLMProvider:
    if _provider_override is not None:
        return _provider_override
    settings = get_settings()
    return _configured_provider(settings.assistant_provider, settings.assistant_model)


@lru_cache(maxsize=4)
def _configured_provider(provider: str, model: str) -> LLMProvider:
    settings = get_settings()
    if provider == "anthropic":
        return AnthropicProvider(settings)
    if provider == "sap_aicore":
        return SapAiCoreProvider(settings)
    raise ProviderError("PROVIDER_CONFIG", f"Unknown ASSISTANT_PROVIDER: {provider}")
