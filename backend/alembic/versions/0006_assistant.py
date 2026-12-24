"""Trip assistant (feature 007, 2026-12-23): conversations, messages, trip drafts and daily usage counters.

Revision ID: 0006_assistant
Revises: 0005_admin_content
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0006_assistant"
down_revision: str | None = "0005_admin_content"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TS = sa.DateTime()  # timestamp without time zone, UTC (repo convention)


def upgrade() -> None:
    op.create_table(
        "AssistantConversation",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("userId", sa.Text, sa.ForeignKey("User.id", ondelete="CASCADE", onupdate="CASCADE"), nullable=False),
        sa.Column("title", sa.Text, nullable=False, server_default=""),
        sa.Column("locale", sa.Text, nullable=False, server_default="vi"),
        sa.Column("provider", sa.Text, nullable=False),
        sa.Column("model", sa.Text, nullable=False),
        sa.Column("createdAt", TS, nullable=False, server_default=sa.func.now()),
        sa.Column("updatedAt", TS, nullable=False, server_default=sa.func.now()),
    )
    op.create_index("AssistantConversation_userId_idx", "AssistantConversation", ["userId"])
    op.create_index("AssistantConversation_updatedAt_idx", "AssistantConversation", ["updatedAt"])

    op.create_table(
        "AssistantMessage",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column(
            "conversationId",
            sa.Text,
            sa.ForeignKey("AssistantConversation.id", ondelete="CASCADE", onupdate="CASCADE"),
            nullable=False,
        ),
        sa.Column("seq", sa.Integer, nullable=False),
        sa.Column("turn", sa.Integer, nullable=False),
        sa.Column("role", sa.Text, nullable=False),
        sa.Column("content", JSONB, nullable=False),
        sa.Column("display", JSONB),
        sa.Column("createdAt", TS, nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("conversationId", "seq", name="AssistantMessage_conversationId_seq_key"),
        sa.CheckConstraint("role IN ('user', 'assistant')", name="AssistantMessage_role_check"),
    )

    op.create_table(
        "AssistantDraft",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("userId", sa.Text, sa.ForeignKey("User.id", ondelete="CASCADE", onupdate="CASCADE"), nullable=False),
        sa.Column(
            "conversationId",
            sa.Text,
            sa.ForeignKey("AssistantConversation.id", ondelete="CASCADE", onupdate="CASCADE"),
        ),
        sa.Column("plan", JSONB, nullable=False),
        sa.Column("card", JSONB, nullable=False),
        sa.Column("savedTourId", sa.Text, sa.ForeignKey("FoodTour.id", ondelete="SET NULL", onupdate="CASCADE")),
        sa.Column("createdAt", TS, nullable=False, server_default=sa.func.now()),
    )
    op.create_index("AssistantDraft_userId_idx", "AssistantDraft", ["userId"])
    op.create_index("AssistantDraft_conversationId_idx", "AssistantDraft", ["conversationId"])

    op.create_table(
        "AssistantUsage",
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("actorId", sa.Text, primary_key=True),
        sa.Column("messages", sa.Integer, nullable=False, server_default="0"),
        sa.Column("inputTokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("outputTokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("cacheReadTokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("updatedAt", TS, nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("AssistantUsage")
    op.drop_index("AssistantDraft_conversationId_idx", table_name="AssistantDraft")
    op.drop_index("AssistantDraft_userId_idx", table_name="AssistantDraft")
    op.drop_table("AssistantDraft")
    op.drop_table("AssistantMessage")
    op.drop_index("AssistantConversation_updatedAt_idx", table_name="AssistantConversation")
    op.drop_index("AssistantConversation_userId_idx", table_name="AssistantConversation")
    op.drop_table("AssistantConversation")
