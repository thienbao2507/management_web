import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimetableEntry(Base):
    __tablename__ = "timetable_entries"
    __table_args__ = (
        CheckConstraint(
            "category IN ('class', 'lab', 'meeting', 'self_study', 'other')",
            name="ck_timetable_entries_category",
        ),
        CheckConstraint(
            "recurrence IN ('weekly', 'once')",
            name="ck_timetable_entries_recurrence",
        ),
        CheckConstraint(
            "color IN ('blue', 'green', 'amber', 'red', 'violet', 'pink', 'teal', 'slate')",
            name="ck_timetable_entries_color",
        ),
        CheckConstraint("end_time > start_time", name="ck_timetable_entries_time_range"),
        CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_timetable_entries_date_range",
        ),
        Index("ix_timetable_entries_owner_user_id", "owner_user_id"),
        Index("ix_timetable_entries_project_id", "project_id"),
        Index("ix_timetable_entries_semester", "semester"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    title = Column(String(200), nullable=False)
    category = Column(String(20), nullable=False)
    recurrence = Column(String(10), nullable=False)
    weekdays = Column(ARRAY(SmallInteger), nullable=False, default=list, server_default="{}")
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    location = Column(String(200), nullable=True)
    online_url = Column(String(1000), nullable=True)
    instructor = Column(String(200), nullable=True)
    semester = Column(String(100), nullable=True)
    notes = Column(Text, nullable=True)
    color = Column(String(10), nullable=False, default="blue", server_default="blue")
    project_id = Column(
        String(36), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
    )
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

    project = relationship("Project")
    exceptions = relationship(
        "TimetableException",
        back_populates="entry",
        cascade="all, delete-orphan",
        order_by="TimetableException.occurrence_date",
        passive_deletes=True,
    )


class TimetableException(Base):
    __tablename__ = "timetable_exceptions"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('cancelled', 'modified')",
            name="ck_timetable_exceptions_kind",
        ),
        CheckConstraint(
            "end_time IS NULL OR start_time IS NULL OR end_time > start_time",
            name="ck_timetable_exceptions_time_range",
        ),
        UniqueConstraint(
            "entry_id", "occurrence_date", name="uq_timetable_exceptions_entry_date"
        ),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    entry_id = Column(
        String(36),
        ForeignKey("timetable_entries.id", ondelete="CASCADE"),
        nullable=False,
    )
    occurrence_date = Column(Date, nullable=False)
    kind = Column(String(10), nullable=False)
    start_time = Column(Time, nullable=True)
    end_time = Column(Time, nullable=True)
    location = Column(String(200), nullable=True)
    note = Column(Text, nullable=True)

    entry = relationship("TimetableEntry", back_populates="exceptions")
