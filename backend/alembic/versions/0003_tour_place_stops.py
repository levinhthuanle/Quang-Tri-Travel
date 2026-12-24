"""Trip stops can be a tourist place (Place) instead of a restaurant (2026-12-23).

A stop now points at exactly one of `restaurantId` / `placeId`. Place stops are sightseeing, not meals, so `mealType`
becomes nullable as well. Existing rows are restaurant stops and keep their values.

Revision ID: 0003_tour_place_stops
Revises: 0002_catalog_places_stays
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_tour_place_stops"
down_revision: str | None = "0002_catalog_places_stays"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CHECK_NAME = "FoodTourStop_one_target_check"


def upgrade() -> None:
    op.add_column(
        "FoodTourStop",
        sa.Column("placeId", sa.Text, sa.ForeignKey("Place.id", ondelete="RESTRICT", onupdate="CASCADE")),
    )
    op.create_index("FoodTourStop_placeId_idx", "FoodTourStop", ["placeId"])
    op.alter_column("FoodTourStop", "restaurantId", existing_type=sa.Text, nullable=True)
    op.alter_column("FoodTourStop", "mealType", existing_type=sa.Enum(name="MealType"), nullable=True)
    op.create_check_constraint(CHECK_NAME, "FoodTourStop", 'num_nonnulls("restaurantId", "placeId") = 1')


def downgrade() -> None:
    # Place stops cannot be represented by the old schema.
    op.execute('DELETE FROM "FoodTourStop" WHERE "placeId" IS NOT NULL')
    op.drop_constraint(CHECK_NAME, "FoodTourStop", type_="check")
    op.alter_column("FoodTourStop", "mealType", existing_type=sa.Enum(name="MealType"), nullable=False)
    op.alter_column("FoodTourStop", "restaurantId", existing_type=sa.Text, nullable=False)
    op.drop_index("FoodTourStop_placeId_idx", table_name="FoodTourStop")
    op.drop_column("FoodTourStop", "placeId")
