"""Admin content management (2026-12-23).

- Place: optional visitor info `openingHoursVi`, `ticketPriceVi` (free text, shown on the place page when present).
- Place, Stay, Restaurant: `editedFields` (camelCase field names an admin changed, plus "images"), `editedAt`,
  `editedById`. The catalog importer (app/seed/catalog_import.py) never overwrites a field listed in `editedFields`.

Revision ID: 0005_admin_content
Revises: 0003_tour_place_stops
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0005_admin_content"
down_revision: str | None = "0003_tour_place_stops"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("Place", "Stay", "Restaurant")


def upgrade() -> None:
    op.add_column("Place", sa.Column("openingHoursVi", sa.Text))
    op.add_column("Place", sa.Column("ticketPriceVi", sa.Text))
    for table in TABLES:
        op.add_column(table, sa.Column("editedFields", JSONB, nullable=False, server_default=sa.text("'[]'::jsonb")))
        op.add_column(table, sa.Column("editedAt", sa.DateTime(timezone=False)))
        op.add_column(
            table,
            sa.Column("editedById", sa.Text, sa.ForeignKey("User.id", ondelete="SET NULL", onupdate="CASCADE")),
        )


def downgrade() -> None:
    for table in TABLES:
        op.drop_column(table, "editedById")
        op.drop_column(table, "editedAt")
        op.drop_column(table, "editedFields")
    op.drop_column("Place", "ticketPriceVi")
    op.drop_column("Place", "openingHoursVi")
