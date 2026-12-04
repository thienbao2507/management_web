from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


VenueType = Literal["CONFERENCE", "JOURNAL", "PREPRINT", "OTHER"]
IndexingType = Literal["SCOPUS", "WOS", "NONE", "UNKNOWN"]
Quartile = Literal["Q1", "Q2", "Q3", "Q4"]
ReadingStatus = Literal["TO_READ", "PASS_1", "PASS_2", "PASS_3", "DONE"]
NoteStatus = Literal["AI_DRAFT", "VERIFIED", "MANUAL"]
PaperSource = Literal["AI_JSON", "ZOTERO", "MANUAL"]
IdeaStatus = Literal["NEW", "EXPLORING", "CHOSEN", "DROPPED"]
SourceField = Literal["limitations", "future_work"]
ImportFormat = Literal["auto", "json", "bibtex", "csl"]
DuplicateMode = Literal["skip", "fill_empty", "overwrite"]
TargetPass = Literal["PASS_1", "PASS_2", "PASS_3", "DONE"]
DependsOnItem = Annotated[str, Field(max_length=500)]


class PaperReadingPlan(BaseModel):
    reading_order: int | None = Field(default=None, ge=1, le=10000)
    reading_phase: str | None = Field(default=None, max_length=32, pattern=r"^[A-Z0-9_]+$")
    target_pass: TargetPass | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=1440)
    read_for: str | None = None
    reading_reason: str | None = None
    depends_on: list[DependsOnItem] = Field(default_factory=list, max_length=20)


class PaperData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1)
    authors: list[str] = Field(default_factory=list)
    year: int | None = Field(default=None, ge=0, le=9999)
    venue: str | None = None
    venue_type: VenueType | None = None
    abstract: str | None = None
    indexing: IndexingType = "UNKNOWN"
    quartile: Quartile | None = None
    doi: str | None = Field(default=None, max_length=255)
    url: str | None = None
    arxiv_id: str | None = Field(default=None, max_length=64)
    pdf_url: str | None = None
    code_url: str | None = None
    tags: list[str] = Field(default_factory=list)
    reading_status: ReadingStatus = "TO_READ"
    priority: int = Field(default=2, ge=1, le=3)
    relevance: int | None = Field(default=None, ge=1, le=5)
    problem: str | None = None
    method: str | None = None
    dataset: str | None = None
    results: str | None = None
    limitations: str | None = None
    future_work: str | None = None
    my_ideas: str | None = None
    notes: str | None = None
    zotero_key: str | None = Field(default=None, max_length=255)

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("must not be empty")
        return value.strip()

    @field_validator("authors", "tags", mode="before")
    @classmethod
    def clean_string_lists(cls, value):
        if value is None:
            return []
        if not isinstance(value, list):
            return value
        return list(dict.fromkeys(item.strip() for item in value if isinstance(item, str) and item.strip()))


class PaperCreate(PaperData, PaperReadingPlan):
    pass


class PaperImport(PaperData):
    uncertain_fields: list[str] = Field(default_factory=list)

    @field_validator("uncertain_fields", mode="before")
    @classmethod
    def clean_uncertain_fields(cls, value):
        return PaperData.clean_string_lists(value)


class PaperUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1)
    authors: list[str] | None = None
    year: int | None = Field(default=None, ge=0, le=9999)
    venue: str | None = None
    venue_type: VenueType | None = None
    abstract: str | None = None
    indexing: IndexingType | None = None
    quartile: Quartile | None = None
    doi: str | None = Field(default=None, max_length=255)
    url: str | None = None
    arxiv_id: str | None = Field(default=None, max_length=64)
    pdf_url: str | None = None
    code_url: str | None = None
    tags: list[str] | None = None
    reading_status: ReadingStatus | None = None
    reading_order: int | None = Field(default=None, ge=1, le=10000)
    reading_phase: str | None = Field(default=None, max_length=32, pattern=r"^[A-Z0-9_]+$")
    target_pass: TargetPass | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=1440)
    read_for: str | None = None
    reading_reason: str | None = None
    depends_on: list[DependsOnItem] | None = Field(default=None, max_length=20)
    priority: int | None = Field(default=None, ge=1, le=3)
    relevance: int | None = Field(default=None, ge=1, le=5)
    problem: str | None = None
    method: str | None = None
    dataset: str | None = None
    results: str | None = None
    limitations: str | None = None
    future_work: str | None = None
    my_ideas: str | None = None
    notes: str | None = None
    zotero_key: str | None = Field(default=None, max_length=255)
    uncertain_fields: list[str] | None = None

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("must not be empty")
        return value.strip()

    @field_validator("authors", "tags", "uncertain_fields", "depends_on", mode="before")
    @classmethod
    def clean_string_lists(cls, value):
        if value is None:
            raise ValueError("must not be null")
        return PaperData.clean_string_lists(value)

    @field_validator("indexing", "reading_status", "priority", mode="before")
    @classmethod
    def required_fields_cannot_be_null(cls, value):
        if value is None:
            raise ValueError("must not be null")
        return value


class PaperResponse(PaperData, PaperReadingPlan):
    model_config = ConfigDict(from_attributes=True)

    id: str
    owner_user_id: str
    note_status: NoteStatus
    uncertain_fields: list[str]
    source: PaperSource
    created_at: datetime
    updated_at: datetime


class ImportPreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    format: ImportFormat = "auto"
    content: str


class ImportFieldError(BaseModel):
    field: str
    message: str


class DuplicateInfo(BaseModel):
    kind: Literal["doi", "title", "batch"]
    paper_id: str | None
    title: str
    note_status: NoteStatus | None


class ImportPreviewRow(BaseModel):
    index: int
    paper: PaperImport | None
    errors: list[ImportFieldError] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    note_status: NoteStatus
    duplicate: DuplicateInfo | None = None


class ImportPreviewResponse(BaseModel):
    rows: list[ImportPreviewRow]
    total: int
    valid: int


class ImportCommitRow(BaseModel):
    model_config = ConfigDict(extra="forbid")

    index: int = Field(ge=0)
    include: bool = True
    duplicate_mode: DuplicateMode = "fill_empty"
    overwrite_verified_notes: bool = False


class ImportCommitRequest(ImportPreviewRequest):
    rows: list[ImportCommitRow] = Field(max_length=200)


class ImportCommitError(BaseModel):
    index: int
    message: str


class ImportCommitResponse(BaseModel):
    created: int
    updated: int
    skipped: int
    errors: list[ImportCommitError]


class ReadingPlanItem(PaperReadingPlan):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1)
    doi: str | None = Field(default=None, max_length=255)
    arxiv_id: str | None = Field(default=None, max_length=64)
    url: str | None = None
    priority: int | None = Field(default=None, ge=1, le=3)
    relevance: int | None = Field(default=None, ge=1, le=5)

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, value):
        return PaperData.validate_title(value)


class ReadingPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    content: str


class ReadingPlanMatch(BaseModel):
    paper_id: str
    title: str
    kind: Literal["doi", "arxiv", "title"]


class ReadingPlanCurrent(BaseModel):
    priority: int
    relevance: int | None
    reading_order: int | None
    reading_phase: str | None


class ReadingPlanPreviewRow(BaseModel):
    index: int
    item: ReadingPlanItem | None
    action: Literal["update", "create", "error"]
    match: ReadingPlanMatch | None = None
    current: ReadingPlanCurrent | None = None
    errors: list[ImportFieldError] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ReadingPlanPreviewResponse(BaseModel):
    rows: list[ReadingPlanPreviewRow]
    total: int
    valid: int


class ReadingPlanCommitRow(BaseModel):
    model_config = ConfigDict(extra="forbid")

    index: int = Field(ge=0)
    include: bool


class ReadingPlanCommitRequest(ReadingPlanRequest):
    rows: list[ReadingPlanCommitRow] = Field(max_length=200)


class ReadingPlanCommitResponse(BaseModel):
    updated: int
    created: int
    skipped: int
    errors: list[ImportCommitError]


class ExportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    paper_ids: list[str] = Field(min_length=1, max_length=200)
    format: Literal["bibtex", "json"]

    @field_validator("paper_ids")
    @classmethod
    def unique_paper_ids(cls, value: list[str]) -> list[str]:
        return list(dict.fromkeys(value))


class IdeaCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    status: IdeaStatus = "NEW"
    paper_ids: list[str] = Field(default_factory=list)
    source_field: SourceField | None = None

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("must not be empty")
        return value.strip()


class IdeaUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = None
    status: IdeaStatus | None = None
    paper_ids: list[str] | None = None
    source_field: SourceField | None = None

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("must not be empty")
        return value.strip()


class IdeaResponse(BaseModel):
    id: str
    owner_user_id: str
    title: str
    description: str | None
    status: IdeaStatus
    paper_ids: list[str]
    source_field: SourceField | None
    created_at: datetime
    updated_at: datetime
