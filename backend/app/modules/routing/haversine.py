"""Pure distance / travel-time helpers. Port of src/modules/routing/haversine.ts @ 33cca9a.

Also hosts the JavaScript number semantics the TS relied on (`Math.round`, `Number(x.toFixed(n))`), so every
module that ports TS arithmetic rounds exactly like the original.
"""

import math
from decimal import ROUND_FLOOR, ROUND_HALF_UP, Decimal
from typing import Literal

EngineTransportMode = Literal["WALKING", "BICYCLE", "MOTORBIKE", "CAR"]

EARTH_RADIUS_KM = 6371
SPEED_KMH_BY_MODE: dict[str, int] = {"WALKING": 7, "BICYCLE": 12, "MOTORBIKE": 24, "CAR": 20}


def js_round(value: float) -> int:
    """JavaScript `Math.round` (halves round towards +infinity), computed exactly."""
    return int((Decimal(value) + Decimal("0.5")).to_integral_value(rounding=ROUND_FLOOR))


def to_fixed(value: float, digits: int = 2) -> float:
    """JavaScript `Number(value.toFixed(digits))` (halves round away from zero on the exact binary value)."""
    return float(Decimal(value).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP))


def js_number_text(value: float | int) -> str:
    """How JavaScript prints a number inside a template string (15.0 -> "15", 0.5 -> "0.5")."""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return repr(value) if isinstance(value, float) else str(value)


def _lat_lng(point) -> tuple[float, float]:
    if isinstance(point, dict):
        return point["latitude"], point["longitude"]
    return point.latitude, point.longitude


def haversine_distance_km(origin, destination) -> float:
    """Great-circle distance in km, rounded to 2 decimals. Points are dicts or objects with latitude/longitude."""
    from_lat, from_lng = _lat_lng(origin)
    to_lat, to_lng = _lat_lng(destination)
    latitude_delta = math.radians(to_lat - from_lat)
    longitude_delta = math.radians(to_lng - from_lng)
    a = (
        math.sin(latitude_delta / 2) ** 2
        + math.cos(math.radians(from_lat)) * math.cos(math.radians(to_lat)) * math.sin(longitude_delta / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return to_fixed(EARTH_RADIUS_KM * c, 2)


def estimate_travel_minutes(distance_km: float, mode: str) -> int:
    return max(1, js_round((distance_km / SPEED_KMH_BY_MODE[mode]) * 60))
