"""add_research_hub

Revision ID: d16f01d5e012
Revises: c15f01d5e011
Create Date: 2026-12-03 00:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d16f01d5e012"
down_revision: Union[str, Sequence[str], None] = "c15f01d5e011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_table(
        "research_papers",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("owner_user_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("authors", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("year", sa.Integer(), nullable=True),
        sa.Column("venue", sa.Text(), nullable=True),
        sa.Column("venue_type", sa.String(length=20), nullable=True),
        sa.Column("abstract", sa.Text(), nullable=True),
        sa.Column("indexing", sa.String(length=10), server_default="UNKNOWN", nullable=False),
        sa.Column("quartile", sa.String(length=2), nullable=True),
        sa.Column("doi", sa.String(length=255), nullable=True),
        sa.Column("url", sa.Text(), nullable=True),
        sa.Column("arxiv_id", sa.String(length=64), nullable=True),
        sa.Column("pdf_url", sa.Text(), nullable=True),
        sa.Column("code_url", sa.Text(), nullable=True),
        sa.Column("tags", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("reading_status", sa.String(length=10), server_default="TO_READ", nullable=False),
        sa.Column("priority", sa.SmallInteger(), server_default="2", nullable=False),
        sa.Column("relevance", sa.SmallInteger(), nullable=True),
        sa.Column("problem", sa.Text(), nullable=True),
        sa.Column("method", sa.Text(), nullable=True),
        sa.Column("dataset", sa.Text(), nullable=True),
        sa.Column("results", sa.Text(), nullable=True),
        sa.Column("limitations", sa.Text(), nullable=True),
        sa.Column("future_work", sa.Text(), nullable=True),
        sa.Column("my_ideas", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("note_status", sa.String(length=10), nullable=False),
        sa.Column("uncertain_fields", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("source", sa.String(length=10), nullable=False),
        sa.Column("zotero_key", sa.String(length=255), nullable=True),
        sa.Column("doi_normalized", sa.String(length=255), nullable=True),
        sa.Column("title_normalized", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "venue_type IS NULL OR venue_type IN ('CONFERENCE', 'JOURNAL', 'PREPRINT', 'OTHER')",
            name="ck_research_papers_venue_type",
        ),
        sa.CheckConstraint(
            "indexing IN ('SCOPUS', 'WOS', 'NONE', 'UNKNOWN')",
            name="ck_research_papers_indexing",
        ),
        sa.CheckConstraint(
            "quartile IS NULL OR quartile IN ('Q1', 'Q2', 'Q3', 'Q4')",
            name="ck_research_papers_quartile",
        ),
        sa.CheckConstraint(
            "reading_status IN ('TO_READ', 'PASS_1', 'PASS_2', 'PASS_3', 'DONE')",
            name="ck_research_papers_reading_status",
        ),
        sa.CheckConstraint("priority BETWEEN 1 AND 3", name="ck_research_papers_priority"),
        sa.CheckConstraint(
            "relevance IS NULL OR relevance BETWEEN 1 AND 5",
            name="ck_research_papers_relevance",
        ),
        sa.CheckConstraint(
            "note_status IN ('AI_DRAFT', 'VERIFIED', 'MANUAL')",
            name="ck_research_papers_note_status",
        ),
        sa.CheckConstraint(
            "source IN ('AI_JSON', 'ZOTERO', 'MANUAL')",
            name="ck_research_papers_source",
        ),
        sa.ForeignKeyConstraint(["owner_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_research_papers_owner_user_id", "research_papers", ["owner_user_id"])
    op.create_index(
        "uq_research_papers_owner_doi_normalized",
        "research_papers",
        ["owner_user_id", "doi_normalized"],
        unique=True,
        postgresql_where=sa.text("doi_normalized IS NOT NULL"),
    )
    op.create_index(
        "ix_research_papers_owner_title_normalized",
        "research_papers",
        ["owner_user_id", "title_normalized"],
    )

    op.create_table(
        "research_ideas",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("owner_user_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=10), server_default="NEW", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "status IN ('NEW', 'EXPLORING', 'CHOSEN', 'DROPPED')",
            name="ck_research_ideas_status",
        ),
        sa.ForeignKeyConstraint(["owner_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_research_ideas_owner_user_id", "research_ideas", ["owner_user_id"])

    op.create_table(
        "research_idea_papers",
        sa.Column("idea_id", sa.String(length=36), nullable=False),
        sa.Column("paper_id", sa.String(length=36), nullable=False),
        sa.Column("source_field", sa.String(length=20), nullable=True),
        sa.CheckConstraint(
            "source_field IS NULL OR source_field IN ('limitations', 'future_work')",
            name="ck_research_idea_papers_source_field",
        ),
        sa.ForeignKeyConstraint(["idea_id"], ["research_ideas.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["paper_id"], ["research_papers.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("idea_id", "paper_id"),
    )


def downgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_table("research_idea_papers")
    op.drop_index("ix_research_ideas_owner_user_id", table_name="research_ideas")
    op.drop_table("research_ideas")
    op.drop_index("ix_research_papers_owner_title_normalized", table_name="research_papers")
    op.drop_index("uq_research_papers_owner_doi_normalized", table_name="research_papers")
    op.drop_index("ix_research_papers_owner_user_id", table_name="research_papers")
    op.drop_table("research_papers")
