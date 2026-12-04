import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, Integer, SmallInteger, String, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ResearchPaper(Base):
    __tablename__ = "research_papers"
    __table_args__ = (
        CheckConstraint(
            "venue_type IS NULL OR venue_type IN ('CONFERENCE', 'JOURNAL', 'PREPRINT', 'OTHER')",
            name="ck_research_papers_venue_type",
        ),
        CheckConstraint(
            "indexing IN ('SCOPUS', 'WOS', 'NONE', 'UNKNOWN')",
            name="ck_research_papers_indexing",
        ),
        CheckConstraint(
            "quartile IS NULL OR quartile IN ('Q1', 'Q2', 'Q3', 'Q4')",
            name="ck_research_papers_quartile",
        ),
        CheckConstraint(
            "reading_status IN ('TO_READ', 'PASS_1', 'PASS_2', 'PASS_3', 'DONE')",
            name="ck_research_papers_reading_status",
        ),
        CheckConstraint("priority BETWEEN 1 AND 3", name="ck_research_papers_priority"),
        CheckConstraint(
            "relevance IS NULL OR relevance BETWEEN 1 AND 5",
            name="ck_research_papers_relevance",
        ),
        CheckConstraint(
            "note_status IN ('AI_DRAFT', 'VERIFIED', 'MANUAL')",
            name="ck_research_papers_note_status",
        ),
        CheckConstraint(
            "source IN ('AI_JSON', 'ZOTERO', 'MANUAL')",
            name="ck_research_papers_source",
        ),
        Index(
            "uq_research_papers_owner_doi_normalized",
            "owner_user_id",
            "doi_normalized",
            unique=True,
            postgresql_where=text("doi_normalized IS NOT NULL"),
        ),
        Index(
            "ix_research_papers_owner_title_normalized",
            "owner_user_id",
            "title_normalized",
        ),
        Index(
            "ix_research_papers_owner_reading_order",
            "owner_user_id",
            "reading_order",
        ),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = Column(Text, nullable=False)
    authors = Column(ARRAY(Text), nullable=False, default=list, server_default="{}")
    year = Column(Integer, nullable=True)
    venue = Column(Text, nullable=True)
    venue_type = Column(String(20), nullable=True)
    abstract = Column(Text, nullable=True)
    indexing = Column(String(10), nullable=False, default="UNKNOWN", server_default="UNKNOWN")
    quartile = Column(String(2), nullable=True)
    doi = Column(String(255), nullable=True)
    url = Column(Text, nullable=True)
    arxiv_id = Column(String(64), nullable=True)
    pdf_url = Column(Text, nullable=True)
    code_url = Column(Text, nullable=True)
    tags = Column(ARRAY(Text), nullable=False, default=list, server_default="{}")
    reading_status = Column(String(10), nullable=False, default="TO_READ", server_default="TO_READ")
    reading_order = Column(Integer, nullable=True)
    reading_phase = Column(String(32), nullable=True)
    target_pass = Column(String(16), nullable=True)
    estimated_minutes = Column(Integer, nullable=True)
    read_for = Column(Text, nullable=True)
    reading_reason = Column(Text, nullable=True)
    depends_on = Column(ARRAY(Text), nullable=False, default=list, server_default="{}")
    priority = Column(SmallInteger, nullable=False, default=2, server_default="2")
    relevance = Column(SmallInteger, nullable=True)
    problem = Column(Text, nullable=True)
    method = Column(Text, nullable=True)
    dataset = Column(Text, nullable=True)
    results = Column(Text, nullable=True)
    limitations = Column(Text, nullable=True)
    future_work = Column(Text, nullable=True)
    my_ideas = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    note_status = Column(String(10), nullable=False)
    uncertain_fields = Column(ARRAY(Text), nullable=False, default=list, server_default="{}")
    source = Column(String(10), nullable=False)
    zotero_key = Column(String(255), nullable=True)
    doi_normalized = Column(String(255), nullable=True)
    title_normalized = Column(Text, nullable=False)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=_utcnow,
        onupdate=_utcnow,
        server_default=func.now(),
    )

    idea_links = relationship(
        "ResearchIdeaPaper", back_populates="paper", cascade="all, delete-orphan"
    )


class ResearchIdea(Base):
    __tablename__ = "research_ideas"
    __table_args__ = (
        CheckConstraint(
            "status IN ('NEW', 'EXPLORING', 'CHOSEN', 'DROPPED')",
            name="ck_research_ideas_status",
        ),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(10), nullable=False, default="NEW", server_default="NEW")
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=_utcnow,
        onupdate=_utcnow,
        server_default=func.now(),
    )

    paper_links = relationship(
        "ResearchIdeaPaper", back_populates="idea", cascade="all, delete-orphan"
    )


class ResearchIdeaPaper(Base):
    __tablename__ = "research_idea_papers"
    __table_args__ = (
        CheckConstraint(
            "source_field IS NULL OR source_field IN ('limitations', 'future_work')",
            name="ck_research_idea_papers_source_field",
        ),
    )

    idea_id = Column(
        String(36), ForeignKey("research_ideas.id", ondelete="CASCADE"), primary_key=True
    )
    paper_id = Column(
        String(36), ForeignKey("research_papers.id", ondelete="CASCADE"), primary_key=True
    )
    source_field = Column(String(20), nullable=True)

    idea = relationship("ResearchIdea", back_populates="paper_links")
    paper = relationship("ResearchPaper", back_populates="idea_links")
