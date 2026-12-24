"""Credit, licence and source page for place photos (photos imported from Wikimedia Commons must be attributed).

Revision ID: 0007_image_credits
Revises: 0006_assistant
"""

import sqlalchemy as sa

from alembic import op

revision: str = "0007_image_credits"
down_revision: str | None = "0006_assistant"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("PlaceImage", sa.Column("credit", sa.Text(), nullable=True))
    op.add_column("PlaceImage", sa.Column("license", sa.Text(), nullable=True))
    op.add_column("PlaceImage", sa.Column("sourceUrl", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("PlaceImage", "sourceUrl")
    op.drop_column("PlaceImage", "license")
    op.drop_column("PlaceImage", "credit")
