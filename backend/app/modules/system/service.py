import logging

from sqlalchemy import text
from sqlalchemy.orm import Session

logger = logging.getLogger("app.system")


def is_database_reachable(db: Session) -> bool:
    try:
        db.execute(text("SELECT 1"))
        return True
    except Exception:  # noqa: BLE001 - any driver error means "unreachable"
        logger.exception("Database health check failed")
        return False
