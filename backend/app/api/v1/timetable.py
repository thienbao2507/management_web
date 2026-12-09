from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.auth import get_request_auth, require_authenticated_request
from app.core.authorization import require_project_access
from app.core.database import get_db
from app.core.timetable import (
    expand_occurrences,
    find_conflicts,
    is_valid_occurrence,
    validate_entry,
)
from app.models.timetable import TimetableEntry, TimetableException
from app.schemas.timetable import (
    ConflictCheckRequest,
    ConflictCheckResponse,
    TimetableEntryCreate,
    TimetableEntryResponse,
    TimetableEntryUpdate,
    TimetableExceptionInput,
    TimetableOccurrenceResponse,
)


router = APIRouter(
    prefix="/timetable",
    tags=["timetable"],
    dependencies=[Depends(require_authenticated_request)],
)
ENTRY_FIELDS = tuple(TimetableEntryCreate.model_fields)


def _owner_id(request: Request) -> str:
    return get_request_auth(request).user.id


def _entry_query(db: Session, owner_user_id: str):
    return (
        db.query(TimetableEntry)
        .options(
            selectinload(TimetableEntry.exceptions),
            joinedload(TimetableEntry.project),
        )
        .filter(TimetableEntry.owner_user_id == owner_user_id)
    )


def _get_entry(db: Session, owner_user_id: str, entry_id: str) -> TimetableEntry:
    entry = _entry_query(db, owner_user_id).filter(TimetableEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Không tìm thấy lịch")
    return entry


def _time_string(value) -> str | None:
    return value.strftime("%H:%M") if value is not None else None


def _entry_response(entry: TimetableEntry) -> dict:
    return {
        "id": entry.id,
        "title": entry.title,
        "category": entry.category,
        "recurrence": entry.recurrence,
        "weekdays": entry.weekdays,
        "start_date": entry.start_date,
        "end_date": entry.end_date,
        "start_time": _time_string(entry.start_time),
        "end_time": _time_string(entry.end_time),
        "location": entry.location,
        "online_url": entry.online_url,
        "instructor": entry.instructor,
        "semester": entry.semester,
        "notes": entry.notes,
        "color": entry.color,
        "project_id": entry.project_id,
        "project_name": entry.project.name if entry.project else None,
        "exceptions": [
            {
                "occurrence_date": exception.occurrence_date,
                "kind": exception.kind,
                "start_time": _time_string(exception.start_time),
                "end_time": _time_string(exception.end_time),
                "location": exception.location,
                "note": exception.note,
            }
            for exception in entry.exceptions
        ],
        "created_at": entry.created_at,
        "updated_at": entry.updated_at,
    }


def _validate(values: dict) -> dict:
    try:
        return validate_entry(values)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


def _require_project(db: Session, project_id: str | None, user_id: str) -> None:
    if project_id is None:
        return
    try:
        require_project_access(db, project_id, user_id, include_archived=True)
    except HTTPException as error:
        if error.status_code == 404:
            raise HTTPException(status_code=404, detail="Không tìm thấy dự án") from error
        raise


@router.get("/entries", response_model=list[TimetableEntryResponse])
def list_entries(
    request: Request,
    q: str | None = Query(default=None),
    semester: str | None = Query(default=None),
    category: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = _entry_query(db, _owner_id(request))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                TimetableEntry.title.ilike(pattern),
                TimetableEntry.location.ilike(pattern),
                TimetableEntry.instructor.ilike(pattern),
            )
        )
    if semester is not None:
        query = query.filter(TimetableEntry.semester == semester)
    if category is not None:
        query = query.filter(TimetableEntry.category == category)
    return [_entry_response(entry) for entry in query.order_by(TimetableEntry.created_at).all()]


@router.post(
    "/entries",
    response_model=TimetableEntryResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_entry(
    payload: TimetableEntryCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    values = _validate(payload.model_dump())
    _require_project(db, values["project_id"], owner_user_id)
    entry = TimetableEntry(owner_user_id=owner_user_id, **values)
    db.add(entry)
    db.commit()
    return _entry_response(_get_entry(db, owner_user_id, entry.id))


@router.get("/entries/{entry_id}", response_model=TimetableEntryResponse)
def get_entry(entry_id: str, request: Request, db: Session = Depends(get_db)):
    return _entry_response(_get_entry(db, _owner_id(request), entry_id))


@router.patch("/entries/{entry_id}", response_model=TimetableEntryResponse)
def update_entry(
    entry_id: str,
    payload: TimetableEntryUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    entry = _get_entry(db, owner_user_id, entry_id)
    values = {field: getattr(entry, field) for field in ENTRY_FIELDS}
    values.update(payload.model_dump(exclude_unset=True))
    values = _validate(values)
    _require_project(db, values["project_id"], owner_user_id)
    changed_to_once = entry.recurrence == "weekly" and values["recurrence"] == "once"
    for field, value in values.items():
        setattr(entry, field, value)
    if changed_to_once:
        entry.exceptions.clear()
    db.commit()
    return _entry_response(_get_entry(db, owner_user_id, entry.id))


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: str, request: Request, db: Session = Depends(get_db)):
    entry = _get_entry(db, _owner_id(request), entry_id)
    db.delete(entry)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/entries/{entry_id}/exceptions/{occurrence_date}",
    response_model=TimetableEntryResponse,
)
def put_exception(
    entry_id: str,
    occurrence_date: date,
    payload: TimetableExceptionInput,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    entry = _get_entry(db, owner_user_id, entry_id)
    if not is_valid_occurrence(entry, occurrence_date):
        raise HTTPException(status_code=422, detail="Ngày này không phải một buổi học hợp lệ")

    location = payload.location.strip() if payload.location and payload.location.strip() else None
    note = payload.note.strip() if payload.note and payload.note.strip() else None
    if payload.kind == "modified" and not any(
        (payload.start_time, payload.end_time, location)
    ):
        raise HTTPException(
            status_code=422,
            detail="Ngoại lệ đổi lịch cần giờ bắt đầu, giờ kết thúc hoặc phòng",
        )
    start_time = (
        datetime.strptime(payload.start_time, "%H:%M").time()
        if payload.start_time
        else entry.start_time
    )
    end_time = (
        datetime.strptime(payload.end_time, "%H:%M").time()
        if payload.end_time
        else entry.end_time
    )
    if payload.kind == "modified" and end_time <= start_time:
        raise HTTPException(status_code=422, detail="Giờ kết thúc phải sau giờ bắt đầu")

    exception = (
        db.query(TimetableException)
        .filter(
            TimetableException.entry_id == entry.id,
            TimetableException.occurrence_date == occurrence_date,
        )
        .first()
    )
    if exception is None:
        exception = TimetableException(entry_id=entry.id, occurrence_date=occurrence_date)
        db.add(exception)
    exception.kind = payload.kind
    exception.start_time = (
        datetime.strptime(payload.start_time, "%H:%M").time()
        if payload.kind == "modified" and payload.start_time
        else None
    )
    exception.end_time = (
        datetime.strptime(payload.end_time, "%H:%M").time()
        if payload.kind == "modified" and payload.end_time
        else None
    )
    exception.location = location if payload.kind == "modified" else None
    exception.note = note
    db.commit()
    return _entry_response(_get_entry(db, owner_user_id, entry.id))


@router.delete(
    "/entries/{entry_id}/exceptions/{occurrence_date}",
    response_model=TimetableEntryResponse,
)
def delete_exception(
    entry_id: str,
    occurrence_date: date,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    entry = _get_entry(db, owner_user_id, entry_id)
    exception = (
        db.query(TimetableException)
        .filter(
            TimetableException.entry_id == entry.id,
            TimetableException.occurrence_date == occurrence_date,
        )
        .first()
    )
    if exception is not None:
        db.delete(exception)
        db.commit()
    return _entry_response(_get_entry(db, owner_user_id, entry.id))


@router.get("/occurrences", response_model=list[TimetableOccurrenceResponse])
def list_occurrences(
    request: Request,
    start: date = Query(...),
    end: date = Query(...),
    db: Session = Depends(get_db),
):
    if end < start or (end - start).days > 61:
        raise HTTPException(
            status_code=422,
            detail="Khoảng ngày phải hợp lệ và không vượt quá 62 ngày",
        )
    entries = _entry_query(db, _owner_id(request)).all()
    return [
        {
            **occurrence,
            "start_time": _time_string(occurrence["start_time"]),
            "end_time": _time_string(occurrence["end_time"]),
        }
        for occurrence in expand_occurrences(entries, start, end)
    ]


@router.post("/conflicts/check", response_model=ConflictCheckResponse)
def check_conflicts(
    payload: ConflictCheckRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    draft = _validate(payload.model_dump(exclude={"exclude_entry_id"}))
    _require_project(db, draft["project_id"], owner_user_id)
    conflicts = find_conflicts(
        draft,
        _entry_query(db, owner_user_id).all(),
        payload.exclude_entry_id,
    )
    return {
        "conflicts": [
            {
                **conflict,
                "start_time": _time_string(conflict["start_time"]),
                "end_time": _time_string(conflict["end_time"]),
            }
            for conflict in conflicts
        ]
    }
