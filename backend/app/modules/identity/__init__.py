"""Identity: password sign-in, registration, logout, current user. Public API: `router`, `Email` (request type)."""

from .router import router
from .schemas import Email

__all__ = ["Email", "router"]
