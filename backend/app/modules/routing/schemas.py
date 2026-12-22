from typing import Annotated, Literal

from pydantic import Field

from app.core.schema import ApiModel

Latitude = Annotated[float, Field(strict=True, ge=-90, le=90, allow_inf_nan=False)]
Longitude = Annotated[float, Field(strict=True, ge=-180, le=180, allow_inf_nan=False)]


class RoutePoint(ApiModel):
    latitude: Latitude
    longitude: Longitude


class RouteRequest(ApiModel):
    """routeRequestSchema (src/modules/routing/route-service.ts @ 33cca9a)."""

    transport_mode: Literal["WALKING", "BICYCLE", "MOTORBIKE", "CAR"] = "MOTORBIKE"
    points: Annotated[list[RoutePoint], Field(min_length=2, max_length=12)]
