"""add_research_reading_plan

Revision ID: e17f01d5e013
Revises: d16f01d5e012
Create Date: 2026-12-04 00:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "e17f01d5e013"
down_revision: Union[str, Sequence[str], None] = "d16f01d5e012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("research_papers", sa.Column("reading_order", sa.Integer(), nullable=True))
    op.add_column("research_papers", sa.Column("reading_phase", sa.String(length=32), nullable=True))
    op.add_column("research_papers", sa.Column("target_pass", sa.String(length=16), nullable=True))
    op.add_column("research_papers", sa.Column("estimated_minutes", sa.Integer(), nullable=True))
    op.add_column("research_papers", sa.Column("read_for", sa.Text(), nullable=True))
    op.add_column("research_papers", sa.Column("reading_reason", sa.Text(), nullable=True))
    op.add_column(
        "research_papers",
        sa.Column(
            "depends_on",
            postgresql.ARRAY(sa.Text()),
            server_default="{}",
            nullable=False,
        ),
    )
    op.create_index(
        "ix_research_papers_owner_reading_order",
        "research_papers",
        ["owner_user_id", "reading_order"],
    )


def downgrade() -> None:
    op.drop_index("ix_research_papers_owner_reading_order", table_name="research_papers")
    op.drop_column("research_papers", "depends_on")
    op.drop_column("research_papers", "reading_reason")
    op.drop_column("research_papers", "read_for")
    op.drop_column("research_papers", "estimated_minutes")
    op.drop_column("research_papers", "target_pass")
    op.drop_column("research_papers", "reading_phase")
    op.drop_column("research_papers", "reading_order")
