"""Baseline: the schema as created by the original Prisma migrations (feature 008).

The SQL files in alembic/prisma_sql/ are the Prisma migrations, copied verbatim and applied in order, so a fresh
database is byte-for-byte the schema the app used before the FastAPI split.

Existing databases that were migrated by Prisma up to 20261213000000_guest_users: run `alembic stamp 0001_baseline`
instead of upgrading (see backend/README.md).

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-13
"""

from collections.abc import Sequence
from pathlib import Path

from alembic import op

revision: str = "0001_baseline"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SQL_DIR = Path(__file__).resolve().parent.parent / "prisma_sql"


def upgrade() -> None:
    for sql_file in sorted(SQL_DIR.glob("*.sql")):
        op.execute(sql_file.read_text(encoding="utf-8"))


def downgrade() -> None:
    raise NotImplementedError("The baseline cannot be downgraded.")
