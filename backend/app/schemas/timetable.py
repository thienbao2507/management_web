from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


Category = Literal["class", "lab", "meeting", "self_study", "other"]
Recurrence = Literal["weekly", "once"]
Color = Literal["blue", "green", "amber", "red", "violet", "pink", "teal", "slate"]
ExceptionKind = Literal["cancelled", "modified"]
OccurrenceStatus = Literal["normal", "cancelled", "modified"]
TimeString = str


class TimetableEntryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    category: Category
    recurrence: Recurrence
    weekdays: list[int] = Field(default_factory=list)
    start_date: date | None = None
    end_date: date | None = None
    start_time: TimeString = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end_time: TimeString = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    location: str | None = None
    online_url: str | None = None
    instructor: str | None = None
    semester: str | None = None
    notes: str | None = None
    color: Color = "blue"
    project_id: str | None = None


class TimetableEntryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = None
    category: Category | None = None
    recurrence: Recurrence | None = None
    weekdays: list[int] | None = None
    start_date: date | None = None
    end_date: date | None = None
    start_time: TimeString | None = Field(
        default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$"
    )
    end_time: TimeString | None = Field(
        default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$"
    )
    location: str | None = None
    online_url: str | None = None
    instructor: str | None = None
    semester: str | None = None
    notes: str | None = None
    color: Color | None = None
    project_id: str | None = None


class TimetableExceptionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: ExceptionKind
    start_time: TimeString | None = Field(
        default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$"
    )
    end_time: TimeString | None = Field(
        default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$"
    )
    location: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=5000)


class TimetableExceptionResponse(BaseModel):
    occurrence_date: date
    kind: ExceptionKind
    start_time: str | None
    end_time: str | None
    location: str | None
    note: str | None


class TimetableEntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    category: Category
    recurrence: Recurrence
    weekdays: list[int]
    start_date: date | None
    end_date: date | None
    start_time: str
    end_time: str
    location: str | None
    online_url: str | None
    instructor: str | None
    semester: str | None
    notes: str | None
    color: Color
    project_id: str | None
    project_name: str | None
    exceptions: list[TimetableExceptionResponse]
    created_at: datetime
    updated_at: datetime


class TimetableOccurrenceResponse(BaseModel):
    entry_id: str
    date: date
    start_time: str
    end_time: str
    location: str | None
    status: OccurrenceStatus
    exception_note: str | None
    conflict_entry_ids: list[str]


class ConflictCheckRequest(TimetableEntryCreate):
    exclude_entry_id: str | None = None


class TimetableConflict(BaseModel):
    entry_id: str
    title: str
    date: date | None
    weekday: int | None
    start_time: str
    end_time: str


class ConflictCheckResponse(BaseModel):
    conflicts: list[TimetableConflict]
