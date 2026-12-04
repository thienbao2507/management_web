from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import PlainTextResponse
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.auth import get_request_auth, require_admin, require_authenticated_request
from app.core.database import get_db
from app.core.research_import import (
    NOTE_FIELDS,
    export_bibtex,
    export_json,
    merge_paper,
    normalize_doi,
    normalize_title,
    parse_import_rows,
)
from app.core.research_reading_plan import match_reading_plan_item, parse_reading_plan_rows
from app.models.research import ResearchIdea, ResearchIdeaPaper, ResearchPaper
from app.schemas.research import (
    ExportRequest,
    IdeaCreate,
    IdeaResponse,
    IdeaUpdate,
    ImportCommitRequest,
    ImportCommitResponse,
    ImportPreviewRequest,
    ImportPreviewResponse,
    PaperCreate,
    PaperResponse,
    PaperUpdate,
    ReadingPlanCommitRequest,
    ReadingPlanCommitResponse,
    ReadingPlanPreviewResponse,
    ReadingPlanRequest,
)


router = APIRouter(
    prefix="/research",
    tags=["research"],
    dependencies=[Depends(require_authenticated_request), Depends(require_admin)],
)

MAX_RESEARCH_BODY_BYTES = 2_000_000
IMPORT_FIELDS = (
    "title",
    "authors",
    "year",
    "venue",
    "venue_type",
    "abstract",
    "indexing",
    "quartile",
    "doi",
    "url",
    "arxiv_id",
    "pdf_url",
    "code_url",
    "tags",
    "reading_status",
    "priority",
    "relevance",
    *NOTE_FIELDS,
    "uncertain_fields",
    "zotero_key",
)
READING_PLAN_FIELDS = (
    "reading_order",
    "reading_phase",
    "target_pass",
    "estimated_minutes",
    "read_for",
    "reading_reason",
    "depends_on",
)


async def require_body_within_limit(request: Request) -> None:
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_RESEARCH_BODY_BYTES:
                raise HTTPException(status_code=413, detail="Research request is too large (max 2 MB)")
        except ValueError:
            pass
    if len(await request.body()) > MAX_RESEARCH_BODY_BYTES:
        raise HTTPException(status_code=413, detail="Research request is too large (max 2 MB)")


def _owner_id(request: Request) -> str:
    return get_request_auth(request).user.id


def _paper_query(db: Session, owner_user_id: str):
    return db.query(ResearchPaper).filter(ResearchPaper.owner_user_id == owner_user_id)


def _get_paper(db: Session, owner_user_id: str, paper_id: str) -> ResearchPaper:
    paper = _paper_query(db, owner_user_id).filter(ResearchPaper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=404, detail="Research paper not found")
    return paper


def _find_duplicate(
    db: Session,
    owner_user_id: str,
    paper: dict,
    exclude_id: str | None = None,
) -> tuple[ResearchPaper | None, str]:
    query = _paper_query(db, owner_user_id)
    if exclude_id:
        query = query.filter(ResearchPaper.id != exclude_id)
    doi_normalized = normalize_doi(paper.get("doi"))
    if doi_normalized:
        return query.filter(ResearchPaper.doi_normalized == doi_normalized).first(), "doi"
    title_normalized = normalize_title(paper["title"])
    return query.filter(ResearchPaper.title_normalized == title_normalized).first(), "title"


def _paper_mapping(paper: ResearchPaper) -> dict:
    return {
        **{field: getattr(paper, field) for field in IMPORT_FIELDS},
        "note_status": paper.note_status,
        "source": paper.source,
    }


def _apply_paper_values(paper: ResearchPaper, values: dict) -> None:
    for field in (*IMPORT_FIELDS, *READING_PLAN_FIELDS, "note_status", "source"):
        if field in values:
            setattr(paper, field, values[field])
    paper.doi_normalized = normalize_doi(paper.doi)
    paper.title_normalized = normalize_title(paper.title)


def _idea_response(idea: ResearchIdea) -> IdeaResponse:
    links = list(idea.paper_links)
    source_fields = {link.source_field for link in links}
    return IdeaResponse(
        id=idea.id,
        owner_user_id=idea.owner_user_id,
        title=idea.title,
        description=idea.description,
        status=idea.status,
        paper_ids=[link.paper_id for link in links],
        source_field=source_fields.pop() if len(source_fields) == 1 else None,
        created_at=idea.created_at,
        updated_at=idea.updated_at,
    )


def _owned_papers(db: Session, owner_user_id: str, paper_ids: list[str]) -> list[ResearchPaper]:
    unique_ids = list(dict.fromkeys(paper_ids))
    if not unique_ids:
        return []
    papers = _paper_query(db, owner_user_id).filter(ResearchPaper.id.in_(unique_ids)).all()
    if len(papers) != len(unique_ids):
        raise HTTPException(status_code=422, detail="paper_ids must contain only your research papers")
    by_id = {paper.id: paper for paper in papers}
    return [by_id[paper_id] for paper_id in unique_ids]


@router.get("/papers", response_model=list[PaperResponse])
def list_papers(
    request: Request,
    q: str | None = None,
    tag: str | None = None,
    reading_status: str | None = None,
    reading_phase: str | None = None,
    note_status: str | None = None,
    venue_type: str | None = None,
    indexing: str | None = None,
    year: int | None = None,
    sort: Literal["year", "priority", "relevance", "reading_order", "updated_at"] = "updated_at",
    order: Literal["asc", "desc"] = "desc",
    db: Session = Depends(get_db),
):
    query = _paper_query(db, _owner_id(request))
    if q:
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                ResearchPaper.title.ilike(pattern),
                func.array_to_string(ResearchPaper.authors, " ").ilike(pattern),
                ResearchPaper.venue.ilike(pattern),
                ResearchPaper.problem.ilike(pattern),
                ResearchPaper.method.ilike(pattern),
                ResearchPaper.dataset.ilike(pattern),
                ResearchPaper.results.ilike(pattern),
                ResearchPaper.limitations.ilike(pattern),
                ResearchPaper.future_work.ilike(pattern),
                ResearchPaper.my_ideas.ilike(pattern),
                ResearchPaper.notes.ilike(pattern),
            )
        )
    if tag:
        query = query.filter(ResearchPaper.tags.any(tag))
    for column, value in (
        (ResearchPaper.reading_status, reading_status),
        (ResearchPaper.reading_phase, reading_phase),
        (ResearchPaper.note_status, note_status),
        (ResearchPaper.venue_type, venue_type),
        (ResearchPaper.indexing, indexing),
        (ResearchPaper.year, year),
    ):
        if value is not None:
            query = query.filter(column == value)
    sort_column = getattr(ResearchPaper, sort)
    return query.order_by(
        (sort_column.asc() if order == "asc" else sort_column.desc()).nullslast(),
        ResearchPaper.updated_at.desc(),
    ).all()


@router.post(
    "/papers",
    response_model=PaperResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_body_within_limit)],
)
def create_paper(payload: PaperCreate, request: Request, db: Session = Depends(get_db)):
    values = payload.model_dump()
    owner_user_id = _owner_id(request)
    duplicate, kind = _find_duplicate(db, owner_user_id, values)
    if duplicate:
        raise HTTPException(status_code=409, detail=f"Duplicate research paper by {kind}")
    paper = ResearchPaper(owner_user_id=owner_user_id, note_status="MANUAL", source="MANUAL")
    _apply_paper_values(paper, values)
    db.add(paper)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="Duplicate research paper") from error
    db.refresh(paper)
    return paper


@router.get("/papers/{paper_id}", response_model=PaperResponse)
def get_paper(paper_id: str, request: Request, db: Session = Depends(get_db)):
    return _get_paper(db, _owner_id(request), paper_id)


@router.patch(
    "/papers/{paper_id}",
    response_model=PaperResponse,
    dependencies=[Depends(require_body_within_limit)],
)
def update_paper(
    paper_id: str,
    payload: PaperUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    paper = _get_paper(db, owner_user_id, paper_id)
    changes = payload.model_dump(exclude_unset=True)
    for field in ("authors", "tags", "uncertain_fields", "depends_on"):
        if field in changes and changes[field] is None:
            changes[field] = []
    candidate = {**_paper_mapping(paper), **changes}
    duplicate, kind = _find_duplicate(db, owner_user_id, candidate, exclude_id=paper.id)
    if duplicate:
        raise HTTPException(status_code=409, detail=f"Duplicate research paper by {kind}")
    _apply_paper_values(paper, changes)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="Duplicate research paper") from error
    db.refresh(paper)
    return paper


@router.delete("/papers/{paper_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_paper(paper_id: str, request: Request, db: Session = Depends(get_db)):
    paper = _get_paper(db, _owner_id(request), paper_id)
    db.delete(paper)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/papers/{paper_id}/verify", response_model=PaperResponse)
def verify_paper(paper_id: str, request: Request, db: Session = Depends(get_db)):
    paper = _get_paper(db, _owner_id(request), paper_id)
    paper.note_status = "VERIFIED"
    paper.uncertain_fields = []
    db.commit()
    db.refresh(paper)
    return paper


def _preview_rows(payload: ImportPreviewRequest, owner_user_id: str, db: Session) -> list[dict]:
    try:
        rows = parse_import_rows(payload.content, payload.format)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    for row in rows:
        if not row["paper"] or row["duplicate"]:
            continue
        duplicate, kind = _find_duplicate(db, owner_user_id, row["paper"])
        if duplicate:
            row["duplicate"] = {
                "kind": kind,
                "paper_id": duplicate.id,
                "title": duplicate.title,
                "note_status": duplicate.note_status,
            }
            if duplicate.note_status in {"VERIFIED", "MANUAL"}:
                row["warnings"].append("Existing verified/manual notes are preserved unless explicitly overwritten")
    return rows


@router.post(
    "/import/preview",
    response_model=ImportPreviewResponse,
    dependencies=[Depends(require_body_within_limit)],
)
def preview_import(
    payload: ImportPreviewRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    rows = _preview_rows(payload, _owner_id(request), db)
    public_rows = [{key: value for key, value in row.items() if key != "source"} for row in rows]
    return {"rows": public_rows, "total": len(rows), "valid": sum(row["paper"] is not None for row in rows)}


@router.post(
    "/import/commit",
    response_model=ImportCommitResponse,
    dependencies=[Depends(require_body_within_limit)],
)
def commit_import(
    payload: ImportCommitRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    try:
        parsed_rows = parse_import_rows(payload.content, payload.format)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    owner_user_id = _owner_id(request)
    selections = {row.index: row for row in payload.rows}
    errors = []
    created = updated = skipped = 0
    seen_selected: dict[tuple[str, str], ResearchPaper] = {}
    parsed_indexes = {row["index"] for row in parsed_rows}
    for missing in sorted(set(selections) - parsed_indexes):
        errors.append({"index": missing, "message": f"Paper #{missing + 1}: row does not exist"})
    try:
        for row in parsed_rows:
            index = row["index"]
            if row["errors"]:
                message = "; ".join(
                    f"field {error['field']}: {error['message']}" for error in row["errors"]
                )
                errors.append({"index": index, "message": f"Paper #{index + 1}: {message}"})
                continue
            selection = selections.get(index)
            if not selection:
                continue
            if not selection.include:
                skipped += 1
                continue
            incoming = {
                **row["paper"],
                "note_status": row["note_status"],
                "source": row["source"],
            }
            doi_normalized = normalize_doi(incoming.get("doi"))
            key = (
                ("doi", doi_normalized)
                if doi_normalized
                else ("title", normalize_title(incoming["title"]))
            )
            duplicate = seen_selected.get(key)
            if not duplicate:
                duplicate, _ = _find_duplicate(db, owner_user_id, incoming)
            if duplicate:
                if selection.duplicate_mode == "skip":
                    skipped += 1
                    seen_selected[key] = duplicate
                    continue
                merged = merge_paper(
                    _paper_mapping(duplicate),
                    incoming,
                    selection.duplicate_mode,
                    selection.overwrite_verified_notes,
                )
                _apply_paper_values(duplicate, merged)
                updated += 1
                seen_selected[key] = duplicate
                continue
            paper = ResearchPaper(owner_user_id=owner_user_id)
            _apply_paper_values(paper, incoming)
            db.add(paper)
            seen_selected[key] = paper
            created += 1
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    return {"created": created, "updated": updated, "skipped": skipped, "errors": errors}


def _reading_plan_rows(
    content: str,
    owner_user_id: str,
    db: Session,
) -> list[dict]:
    try:
        rows = parse_reading_plan_rows(content)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    papers = _paper_query(db, owner_user_id).all()
    matched_papers: dict[str, int] = {}
    for row in rows:
        if not row["item"] or row["errors"]:
            continue
        paper, kind = match_reading_plan_item(row["item"], papers)
        if not paper:
            continue
        row["action"] = "update"
        row["match"] = {"paper_id": paper.id, "title": paper.title, "kind": kind}
        row["current"] = {
            "priority": paper.priority,
            "relevance": paper.relevance,
            "reading_order": paper.reading_order,
            "reading_phase": paper.reading_phase,
        }
        row["_paper"] = paper
        if paper.id in matched_papers:
            row["action"] = "error"
            row["errors"].append(
                {
                    "field": "item",
                    "message": f"Trùng với dòng #{matched_papers[paper.id] + 1}",
                }
            )
        else:
            matched_papers[paper.id] = row["index"]
    return rows


@router.post("/reading-plan/preview", response_model=ReadingPlanPreviewResponse)
def preview_reading_plan(
    payload: ReadingPlanRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    rows = _reading_plan_rows(payload.content, _owner_id(request), db)
    return {
        "rows": rows,
        "total": len(rows),
        "valid": sum(row["action"] != "error" for row in rows),
    }


@router.post("/reading-plan/commit", response_model=ReadingPlanCommitResponse)
def commit_reading_plan(
    payload: ReadingPlanCommitRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    rows = _reading_plan_rows(payload.content, owner_user_id, db)
    selections = {selection.index: selection for selection in payload.rows}
    parsed_indexes = {row["index"] for row in rows}
    errors = [
        {"index": index, "message": f"Dòng #{index + 1}: không tồn tại"}
        for index in sorted(set(selections) - parsed_indexes)
    ]
    updated = created = skipped = 0
    try:
        for row in rows:
            index = row["index"]
            if row["errors"]:
                message = "; ".join(
                    f"{error['field']}: {error['message']}" for error in row["errors"]
                )
                errors.append({"index": index, "message": f"Dòng #{index + 1}: {message}"})
                continue
            selection = selections.get(index)
            if not selection:
                errors.append({"index": index, "message": f"Dòng #{index + 1}: không có trong rows"})
                continue
            if not selection.include:
                skipped += 1
                continue
            item = row["item"]
            paper = row.get("_paper")
            if paper:
                for field in READING_PLAN_FIELDS:
                    setattr(paper, field, item[field])
                if item["priority"] is not None:
                    paper.priority = item["priority"]
                if item["relevance"] is not None:
                    paper.relevance = item["relevance"]
                updated += 1
                continue
            paper = ResearchPaper(
                owner_user_id=owner_user_id,
                title=item["title"],
                doi=item["doi"],
                doi_normalized=normalize_doi(item["doi"]),
                arxiv_id=item["arxiv_id"],
                url=item["url"],
                title_normalized=normalize_title(item["title"]),
                priority=item["priority"] if item["priority"] is not None else 2,
                relevance=item["relevance"],
                note_status="MANUAL",
                source="MANUAL",
                **{field: item[field] for field in READING_PLAN_FIELDS},
            )
            db.add(paper)
            created += 1
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    return {"updated": updated, "created": created, "skipped": skipped, "errors": errors}


@router.post(
    "/export",
    response_class=PlainTextResponse,
    dependencies=[Depends(require_body_within_limit)],
)
def export_papers(payload: ExportRequest, request: Request, db: Session = Depends(get_db)):
    owner_user_id = _owner_id(request)
    papers = _paper_query(db, owner_user_id).filter(ResearchPaper.id.in_(payload.paper_ids)).all()
    by_id = {paper.id: paper for paper in papers}
    if any(paper_id not in by_id for paper_id in payload.paper_ids):
        raise HTTPException(status_code=404, detail="Research paper not found")
    ordered = [by_id[paper_id] for paper_id in payload.paper_ids]
    content = export_bibtex(ordered) if payload.format == "bibtex" else export_json(ordered)
    filename = f"research-papers.{ 'bib' if payload.format == 'bibtex' else 'json' }"
    return PlainTextResponse(
        content,
        media_type="text/plain",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/ideas", response_model=list[IdeaResponse])
def list_ideas(request: Request, db: Session = Depends(get_db)):
    ideas = (
        db.query(ResearchIdea)
        .filter(ResearchIdea.owner_user_id == _owner_id(request))
        .order_by(ResearchIdea.updated_at.desc())
        .all()
    )
    return [_idea_response(idea) for idea in ideas]


@router.post(
    "/ideas",
    response_model=IdeaResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_body_within_limit)],
)
def create_idea(payload: IdeaCreate, request: Request, db: Session = Depends(get_db)):
    owner_user_id = _owner_id(request)
    papers = _owned_papers(db, owner_user_id, payload.paper_ids)
    idea = ResearchIdea(
        owner_user_id=owner_user_id,
        title=payload.title,
        description=payload.description,
        status=payload.status,
    )
    idea.paper_links = [
        ResearchIdeaPaper(paper=paper, source_field=payload.source_field) for paper in papers
    ]
    db.add(idea)
    db.commit()
    db.refresh(idea)
    return _idea_response(idea)


def _get_idea(db: Session, owner_user_id: str, idea_id: str) -> ResearchIdea:
    idea = (
        db.query(ResearchIdea)
        .filter(ResearchIdea.id == idea_id, ResearchIdea.owner_user_id == owner_user_id)
        .first()
    )
    if not idea:
        raise HTTPException(status_code=404, detail="Research idea not found")
    return idea


@router.patch(
    "/ideas/{idea_id}",
    response_model=IdeaResponse,
    dependencies=[Depends(require_body_within_limit)],
)
def update_idea(
    idea_id: str,
    payload: IdeaUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    owner_user_id = _owner_id(request)
    idea = _get_idea(db, owner_user_id, idea_id)
    changes = payload.model_dump(exclude_unset=True)
    paper_ids = changes.pop("paper_ids", None)
    source_field_supplied = "source_field" in changes
    source_field = changes.pop("source_field", None)
    for field, value in changes.items():
        setattr(idea, field, value)
    if paper_ids is not None:
        papers = _owned_papers(db, owner_user_id, paper_ids)
        idea.paper_links = [
            ResearchIdeaPaper(paper=paper, source_field=source_field) for paper in papers
        ]
    elif source_field_supplied:
        for link in idea.paper_links:
            link.source_field = source_field
    idea.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(idea)
    return _idea_response(idea)


@router.delete("/ideas/{idea_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_idea(idea_id: str, request: Request, db: Session = Depends(get_db)):
    idea = _get_idea(db, _owner_id(request), idea_id)
    db.delete(idea)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
