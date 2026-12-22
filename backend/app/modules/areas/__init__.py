"""Tourism areas. Public API: `router`, `list_active_areas`."""

from .router import router
from .service import list_active_areas

__all__ = ["list_active_areas", "router"]
