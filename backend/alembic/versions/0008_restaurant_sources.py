"""Provenance for restaurants: `sources` (URLs / dataset ids) and `flags` (e.g. needs_review), like Place and Stay.

Revision ID: 0008_restaurant_sources
Revises: 0007_image_credits
"""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0008_restaurant_sources"
down_revision: str | None = "0007_image_credits"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("Restaurant", sa.Column("sources", JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")))
    op.add_column("Restaurant", sa.Column("flags", JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")))


def downgrade() -> None:
    op.drop_column("Restaurant", "flags")
    op.drop_column("Restaurant", "sources")
