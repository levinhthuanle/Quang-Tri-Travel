"""Keeps the assistant's knowledge index (Weaviate, built by `python -m app.cli index-knowledge`) in step with admin
edits — the single hook every admin content write goes through.

The assistant module only offers a full rebuild (`app.modules.assistant.retrieval.index_knowledge`), so edits are
debounced: the first change schedules one rebuild `REINDEX_DELAY_SECONDS` later in a background thread, and changes in
between are folded into it. Nothing runs under APP_ENV=test or when the assistant module is not installed.
TODO(assistant): switch to a per-record upsert/delete once the assistant module exposes one.
"""

import logging
import threading

from app.core.config import get_settings

log = logging.getLogger(__name__)

REINDEX_DELAY_SECONDS = 60.0

_lock = threading.Lock()
_timer: threading.Timer | None = None
_pending: set[tuple[str, str]] = set()


def pending_changes() -> set[tuple[str, str]]:
    with _lock:
        return set(_pending)


def _enabled() -> bool:
    if get_settings().environment == "test":
        return False
    try:
        from app.modules.assistant.retrieval import index_knowledge  # noqa: F401
    except Exception:  # module missing or its optional dependencies (weaviate, embeddings) not installed
        return False
    return True


def record_changed(kind: str, record_id: str) -> None:
    """Called after an admin write to a place, stay, restaurant or area."""
    global _timer
    with _lock:
        _pending.add((kind, record_id))
        if _timer is not None or not _enabled():
            return
        _timer = threading.Timer(REINDEX_DELAY_SECONDS, _rebuild)
        _timer.daemon = True
        _timer.start()


def _rebuild() -> None:
    global _timer
    with _lock:
        changes = set(_pending)
        _pending.clear()
        _timer = None
    try:
        from app.core.db import SessionLocal
        from app.modules.assistant.retrieval import index_knowledge

        with SessionLocal() as db:
            summary = index_knowledge(db)
        log.info("Knowledge index rebuilt after %d admin change(s): %s", len(changes), summary)
    except Exception:  # never break the API because the index is unavailable; `index-knowledge` can be run by hand
        log.exception("Knowledge index rebuild after admin edits failed; run `python -m app.cli index-knowledge`.")
