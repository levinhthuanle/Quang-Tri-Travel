"""Favorites. Public API: `router`, is_favorite, count_favorites, list_favorites."""

from .router import router
from .service import count_favorites, is_favorite, list_favorites

__all__ = ["count_favorites", "is_favorite", "list_favorites", "router"]
