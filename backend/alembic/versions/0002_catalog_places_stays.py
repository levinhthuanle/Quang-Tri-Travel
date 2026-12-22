"""Real catalog data: places, stays, and restaurant fields for imported data (data_clean, 2026-12-22).

Revision ID: 0002_catalog_places_stays
Revises: 0001_baseline
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0002_catalog_places_stays"
down_revision: str | None = "0001_baseline"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TS = sa.DateTime(timezone=False)


def _timestamps():
    return [
        sa.Column("createdAt", TS, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updatedAt", TS, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    ]


def upgrade() -> None:
    op.create_table(
        "Place",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("areaId", sa.Text, sa.ForeignKey("Area.id", ondelete="RESTRICT", onupdate="CASCADE"), nullable=False),
        sa.Column("slug", sa.Text, nullable=False, unique=True),
        sa.Column("code", sa.Text),
        sa.Column("nameVi", sa.Text, nullable=False),
        sa.Column("nameEn", sa.Text),
        sa.Column("subtitleVi", sa.Text),
        sa.Column("descriptionVi", sa.Text, nullable=False, server_default=""),
        sa.Column("address", sa.Text, nullable=False, server_default=""),
        sa.Column("latitude", sa.Float),
        sa.Column("longitude", sa.Float),
        sa.Column("sources", JSONB, nullable=False, server_default="[]"),
        sa.Column("flags", JSONB, nullable=False, server_default="[]"),
        sa.Column("sortOrder", sa.Integer, nullable=False, server_default="0"),
        sa.Column("isActive", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("isDemo", sa.Boolean, nullable=False, server_default=sa.false()),
        *_timestamps(),
    )
    op.create_index("Place_areaId_idx", "Place", ["areaId"])
    op.create_table(
        "PlaceImage",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column(
            "placeId", sa.Text, sa.ForeignKey("Place.id", ondelete="CASCADE", onupdate="CASCADE"), nullable=False
        ),
        sa.Column("url", sa.Text, nullable=False),
        sa.Column("alt", sa.Text, nullable=False),
        sa.Column("sortOrder", sa.Integer, nullable=False, server_default="0"),
        sa.Column("createdAt", TS, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )
    op.create_index("PlaceImage_placeId_idx", "PlaceImage", ["placeId"])
    op.create_table(
        "Stay",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("areaId", sa.Text, sa.ForeignKey("Area.id", ondelete="RESTRICT", onupdate="CASCADE"), nullable=False),
        sa.Column("slug", sa.Text, nullable=False, unique=True),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("address", sa.Text, nullable=False, server_default=""),
        sa.Column("latitude", sa.Float),
        sa.Column("longitude", sa.Float),
        sa.Column("phones", JSONB, nullable=False, server_default="[]"),
        sa.Column("services", JSONB, nullable=False, server_default="[]"),
        sa.Column("sources", JSONB, nullable=False, server_default="[]"),
        sa.Column("flags", JSONB, nullable=False, server_default="[]"),
        sa.Column("isActive", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("isDemo", sa.Boolean, nullable=False, server_default=sa.false()),
        *_timestamps(),
    )
    op.create_index("Stay_areaId_idx", "Stay", ["areaId"])
    op.create_table(
        "StayImage",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("stayId", sa.Text, sa.ForeignKey("Stay.id", ondelete="CASCADE", onupdate="CASCADE"), nullable=False),
        sa.Column("url", sa.Text, nullable=False),
        sa.Column("alt", sa.Text, nullable=False),
        sa.Column("sortOrder", sa.Integer, nullable=False, server_default="0"),
        sa.Column("createdAt", TS, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )
    op.create_index("StayImage_stayId_idx", "StayImage", ["stayId"])
    op.add_column("Restaurant", sa.Column("phone", sa.Text))
    op.add_column("Restaurant", sa.Column("hasPriceInfo", sa.Boolean, nullable=False, server_default=sa.true()))
    op.add_column(
        "Restaurant",
        sa.Column("stayId", sa.Text, sa.ForeignKey("Stay.id", ondelete="SET NULL", onupdate="CASCADE")),
    )
    op.add_column("RestaurantImage", sa.Column("kind", sa.Text, nullable=False, server_default="photo"))


def downgrade() -> None:
    op.drop_column("RestaurantImage", "kind")
    op.drop_column("Restaurant", "stayId")
    op.drop_column("Restaurant", "hasPriceInfo")
    op.drop_column("Restaurant", "phone")
    for table in ("StayImage", "Stay", "PlaceImage", "Place"):
        op.drop_table(table)
