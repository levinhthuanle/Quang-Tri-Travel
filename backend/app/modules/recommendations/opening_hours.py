"""Port of src/modules/recommendations/opening-hours.ts @ 33cca9a.

The TS used `Date#getDay()` / `getHours()`, i.e. the server's local clock, which was Vietnam time. Here the instant is
converted explicitly to Vietnam time (UTC+7, no DST), so the result no longer depends on the server time zone.
Naive datetimes are taken as UTC (the database convention).
"""

from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta, timezone

VIETNAM_TZ = timezone(timedelta(hours=7), "Asia/Ho_Chi_Minh")


def to_vietnam_time(value: datetime) -> datetime:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(VIETNAM_TZ)


def _minutes_from_time(value: str) -> int:
    hours, minutes = value.split(":")[:2]
    return int(hours) * 60 + int(minutes)


def _is_within_window(current: int, open_minutes: int, close_minutes: int) -> bool:
    if open_minutes == close_minutes:
        return False
    if close_minutes > open_minutes:
        return open_minutes <= current <= close_minutes
    return current >= open_minutes or current <= close_minutes


def is_open_at(opening_hours: Sequence[Mapping], moment: datetime) -> bool:
    """Items use the TS keys: dayOfWeek (0 = Sunday), openTime, closeTime, breakStart, breakEnd, isClosed."""
    local = to_vietnam_time(moment)
    day_of_week = (local.weekday() + 1) % 7  # JS getDay(): Sunday = 0
    hour = next((item for item in opening_hours if item["dayOfWeek"] == day_of_week), None)
    if hour is None or hour["isClosed"]:
        return False

    current = local.hour * 60 + local.minute
    if not _is_within_window(current, _minutes_from_time(hour["openTime"]), _minutes_from_time(hour["closeTime"])):
        return False

    break_start, break_end = hour.get("breakStart"), hour.get("breakEnd")
    if break_start and break_end:
        return not _is_within_window(current, _minutes_from_time(break_start), _minutes_from_time(break_end))
    return True
