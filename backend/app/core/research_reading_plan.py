import json
import re
from collections.abc import Iterable, Mapping
from typing import Any

from pydantic import ValidationError

from app.core.research_import import extract_json_text, normalize_doi, normalize_title
from app.schemas.research import ReadingPlanItem


MAX_READING_PLAN_BYTES = 2_000_000
MAX_READING_PLAN_PAPERS = 200
READING_PLAN_ALIASES = {
    "title": "title",
    "doi": "doi",
    "arxivId": "arxiv_id",
    "url": "url",
    "order": "reading_order",
    "phase": "reading_phase",
    "targetPass": "target_pass",
    "estimatedMinutes": "estimated_minutes",
    "readFor": "read_for",
    "reason": "reading_reason",
    "dependsOn": "depends_on",
    "priority": "priority",
    "relevance": "relevance",
}


def normalize_arxiv(value: str | None) -> str | None:
    if not value or not value.strip():
        return None
    normalized = value.strip().lower()
    normalized = re.sub(r"^arxiv:\s*", "", normalized)
    normalized = re.sub(r"^https?://arxiv\.org/(?:abs|pdf)/", "", normalized)
    normalized = re.sub(r"\.pdf$", "", normalized)
    normalized = re.sub(r"v\d+$", "", normalized)
    return normalized or None


def _paper_value(paper: Any, field: str) -> Any:
    return paper.get(field) if isinstance(paper, Mapping) else getattr(paper, field, None)


def match_reading_plan_item(
    item: Mapping[str, Any] | ReadingPlanItem,
    papers: Iterable[Any],
) -> tuple[Any | None, str | None]:
    candidates = list(papers)
    doi = normalize_doi(_paper_value(item, "doi"))
    if doi:
        for paper in candidates:
            paper_doi = _paper_value(paper, "doi_normalized") or _paper_value(paper, "doi")
            if normalize_doi(paper_doi) == doi:
                return paper, "doi"
    arxiv = normalize_arxiv(_paper_value(item, "arxiv_id"))
    if arxiv:
        for paper in candidates:
            if normalize_arxiv(_paper_value(paper, "arxiv_id")) == arxiv:
                return paper, "arxiv"
    title = normalize_title(_paper_value(item, "title"))
    for paper in candidates:
        paper_title = _paper_value(paper, "title_normalized") or normalize_title(
            _paper_value(paper, "title") or ""
        )
        if paper_title == title:
            return paper, "title"
    return None, None


def _load_reading_plan(content: str) -> list[Any]:
    if len(content.encode("utf-8")) > MAX_READING_PLAN_BYTES:
        raise ValueError("Nội dung kế hoạch đọc vượt quá 2 MB")
    try:
        value = json.loads(extract_json_text(content))
    except (TypeError, json.JSONDecodeError) as error:
        message = error.msg if isinstance(error, json.JSONDecodeError) else str(error)
        raise ValueError(f"JSON không hợp lệ: {message}") from error

    if isinstance(value, dict) and "schemaVersion" in value:
        version = value["schemaVersion"]
        if not isinstance(version, str) or not version.startswith("1.0-reading-plan"):
            raise ValueError('schemaVersion phải bắt đầu bằng "1.0-reading-plan"')
    if isinstance(value, list):
        papers = value
    elif isinstance(value, dict) and "papers" in value:
        papers = value["papers"]
        if not isinstance(papers, list):
            raise ValueError("papers phải là một mảng")
    elif isinstance(value, dict):
        papers = [{key: item for key, item in value.items() if key != "schemaVersion"}]
    else:
        raise ValueError("JSON kế hoạch đọc phải là object hoặc mảng")
    if len(papers) > MAX_READING_PLAN_PAPERS:
        raise ValueError(f"Kế hoạch đọc chỉ được có tối đa {MAX_READING_PLAN_PAPERS} dòng")
    return papers


def parse_reading_plan_rows(content: str) -> list[dict[str, Any]]:
    raw_items = _load_reading_plan(content)
    rows: list[dict[str, Any]] = []
    seen: dict[tuple[str, str], int] = {}
    for index, raw in enumerate(raw_items):
        warnings: list[str] = []
        if isinstance(raw, dict):
            canonical = {}
            for key, value in raw.items():
                field = READING_PLAN_ALIASES.get(key)
                if field:
                    canonical[field] = value
                else:
                    warnings.append(f"Unknown field ignored: {key}")
        else:
            canonical = {"title": raw}
        try:
            item = ReadingPlanItem.model_validate(canonical).model_dump()
            errors = []
        except ValidationError as error:
            item = None
            errors = [
                {"field": ".".join(str(part) for part in detail["loc"]), "message": detail["msg"]}
                for detail in error.errors()
            ]

        if item:
            keys = []
            doi = normalize_doi(item.get("doi"))
            arxiv = normalize_arxiv(item.get("arxiv_id"))
            title = normalize_title(item["title"])
            if doi:
                keys.append(("doi", doi))
            if arxiv:
                keys.append(("arxiv", arxiv))
            keys.append(("title", title))
            previous = next((seen[key] for key in keys if key in seen), None)
            if previous is not None:
                errors.append({"field": "item", "message": f"Trùng với dòng #{previous + 1}"})
            else:
                for key in keys:
                    seen[key] = index
        rows.append(
            {
                "index": index,
                "item": item,
                "action": "error" if errors else "create",
                "match": None,
                "current": None,
                "errors": errors,
                "warnings": warnings,
            }
        )
    return rows
