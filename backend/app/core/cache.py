from collections.abc import Callable
from threading import Lock
from typing import Any

from cachetools import TTLCache

# Shared cache names: readers in catalog/areas, invalidated by admin writes.
CATALOG_CACHE = "catalog"
AREAS_CACHE = "areas"

_caches: dict[str, TTLCache] = {}
_lock = Lock()


def cached(name: str, ttl_seconds: int, loader: Callable[[], Any]) -> Any:
    """Process-local TTL cache for public, rarely changing reads (catalog, areas). Replaces Next's unstable_cache."""
    with _lock:
        cache = _caches.setdefault(name, TTLCache(maxsize=1, ttl=ttl_seconds))
        if "value" in cache:
            return cache["value"]
    value = loader()
    with _lock:
        cache["value"] = value
    return value


def invalidate(*names: str) -> None:
    """Drop cached values after a write (e.g. admin edits a restaurant)."""
    with _lock:
        for name in names:
            cache = _caches.get(name)
            if cache is not None:
                cache.clear()
