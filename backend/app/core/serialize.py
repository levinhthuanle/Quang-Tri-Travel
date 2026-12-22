from datetime import UTC, date, datetime
from enum import Enum
from typing import Any


def iso(value: datetime | None) -> str | None:
    """Prisma-style ISO string in UTC with milliseconds: 2026-12-13T07:30:00.000Z."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def plain(value: Any) -> Any:
    """Make ORM-derived dicts JSON-ready the way Prisma did (enums as strings, datetimes as ISO UTC)."""
    if isinstance(value, datetime):
        return iso(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, dict):
        return {key: plain(item) for key, item in value.items()}
    if isinstance(value, list | tuple):
        return [plain(item) for item in value]
    return value
