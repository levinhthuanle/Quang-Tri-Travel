from typing import Any

from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel


def _dump(value: Any) -> Any:
    if isinstance(value, BaseModel):
        return value.model_dump(by_alias=True, mode="json")
    if isinstance(value, list):
        return [_dump(item) for item in value]
    if isinstance(value, dict):
        return {key: _dump(item) for key, item in value.items()}
    return jsonable_encoder(value)


def ok(data: Any, status: int = 200) -> JSONResponse:
    """Standard success envelope `{ ok: true, data }` (contracts/api.md)."""
    return JSONResponse({"ok": True, "data": _dump(data)}, status_code=status)
