"""Home dashboard. Public API: `router`, `get_home`."""

from .router import router
from .service import get_home

__all__ = ["get_home", "router"]
