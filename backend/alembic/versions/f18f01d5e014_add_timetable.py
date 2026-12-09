"""add_timetable

Revision ID: f18f01d5e014
Revises: e17f01d5e013
Create Date: 2026-12-09 00:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "f18f01d5e014"
down_revision: Union[str, Sequence[str], None] = "e17f01d5e013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_table(
        "timetable_entries",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("owner_user_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=20), nullable=False),
        sa.Column("recurrence", sa.String(length=10), nullable=False),
        sa.Column(
            "weekdays",
            postgresql.ARRAY(sa.SmallInteger()),
            server_default="{}",
            nullable=False,
        ),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("location", sa.String(length=200), nullable=True),
        sa.Column("online_url", sa.String(length=1000), nullable=True),
        sa.Column("instructor", sa.String(length=200), nullable=True),
        sa.Column("semester", sa.String(length=100), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("color", sa.String(length=10), server_default="blue", nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "category IN ('class', 'lab', 'meeting', 'self_study', 'other')",
            name="ck_timetable_entries_category",
        ),
        sa.CheckConstraint(
            "recurrence IN ('weekly', 'once')",
            name="ck_timetable_entries_recurrence",
        ),
        sa.CheckConstraint(
            "color IN ('blue', 'green', 'amber', 'red', 'violet', 'pink', 'teal', 'slate')",
            name="ck_timetable_entries_color",
        ),
        sa.CheckConstraint("end_time > start_time", name="ck_timetable_entries_time_range"),
        sa.CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_timetable_entries_date_range",
        ),
        sa.ForeignKeyConstraint(["owner_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_timetable_entries_owner_user_id", "timetable_entries", ["owner_user_id"]
    )
    op.create_index(
        "ix_timetable_entries_project_id", "timetable_entries", ["project_id"]
    )
    op.create_index("ix_timetable_entries_semester", "timetable_entries", ["semester"])

    op.create_table(
        "timetable_exceptions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("entry_id", sa.String(length=36), nullable=False),
        sa.Column("occurrence_date", sa.Date(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=True),
        sa.Column("end_time", sa.Time(), nullable=True),
        sa.Column("location", sa.String(length=200), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "kind IN ('cancelled', 'modified')",
            name="ck_timetable_exceptions_kind",
        ),
        sa.CheckConstraint(
            "end_time IS NULL OR start_time IS NULL OR end_time > start_time",
            name="ck_timetable_exceptions_time_range",
        ),
        sa.ForeignKeyConstraint(
            ["entry_id"], ["timetable_entries.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "entry_id", "occurrence_date", name="uq_timetable_exceptions_entry_date"
        ),
    )


def downgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_table("timetable_exceptions")
    op.drop_index("ix_timetable_entries_semester", table_name="timetable_entries")
    op.drop_index("ix_timetable_entries_project_id", table_name="timetable_entries")
    op.drop_index("ix_timetable_entries_owner_user_id", table_name="timetable_entries")
    op.drop_table("timetable_entries")
