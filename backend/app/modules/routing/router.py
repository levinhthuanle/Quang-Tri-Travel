from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.core.responses import ok

from .schemas import RouteRequest
from .service import route

router = APIRouter(tags=["routing"])


@router.post("/maps/route")
def estimate_route_endpoint(body: RouteRequest) -> JSONResponse:
    points = [point.model_dump() for point in body.points]
    return ok(route(points, body.transport_mode))
