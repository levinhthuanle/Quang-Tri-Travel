import importlib
import pkgutil

from fastapi import APIRouter, FastAPI

import app.modules as modules_pkg
from app.core.errors import install_error_handlers


def _discover_routers() -> list[APIRouter]:
    """Every module package that exposes `router` in its __init__.py is mounted under /api."""
    routers: list[APIRouter] = []
    for info in sorted(pkgutil.iter_modules(modules_pkg.__path__), key=lambda item: item.name):
        module = importlib.import_module(f"{modules_pkg.__name__}.{info.name}")
        router = getattr(module, "router", None)
        if isinstance(router, APIRouter):
            routers.append(router)
    return routers


def create_app() -> FastAPI:
    app = FastAPI(
        title="Về Quảng Trị API",
        version="0.1.0",
        description="Backend of Về Quảng Trị. Contract: specs/008-fastapi-backend/contracts/api.md",
        docs_url="/docs",
        openapi_url="/openapi.json",
    )
    install_error_handlers(app)
    for router in _discover_routers():
        app.include_router(router, prefix="/api")
    return app


app = create_app()
