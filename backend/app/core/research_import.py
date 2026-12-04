import json
import re
import unicodedata
from collections import Counter
from collections.abc import Iterable, Mapping
from typing import Any

from pydantic import ValidationError

from app.schemas.research import PaperImport


MAX_IMPORT_PAPERS = 200
NOTE_FIELDS = (
    "problem",
    "method",
    "dataset",
    "results",
    "limitations",
    "future_work",
    "my_ideas",
    "notes",
)
PAPER_FIELDS = tuple(PaperImport.model_fields)
JSON_ALIASES = {
    "venueType": "venue_type",
    "arxivId": "arxiv_id",
    "pdfUrl": "pdf_url",
    "codeUrl": "code_url",
    "readingStatus": "reading_status",
    "futureWork": "future_work",
    "myIdeas": "my_ideas",
    "uncertainFields": "uncertain_fields",
    "zoteroKey": "zotero_key",
}


def extract_json_text(content: str) -> str:
    text = content.strip()
    match = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", text, flags=re.IGNORECASE | re.DOTALL)
    return match.group(1).strip() if match else text


def _load_json(content: str) -> Any:
    try:
        value = json.loads(extract_json_text(content))
    except (TypeError, json.JSONDecodeError) as error:
        raise ValueError(f"Invalid JSON: {error.msg if isinstance(error, json.JSONDecodeError) else error}") from error
    if isinstance(value, dict) and str(value.get("schemaVersion", "")).startswith(
        "1.0-reading-plan"
    ):
        raise ValueError("Đây là kế hoạch đọc — hãy dùng tab Kế hoạch đọc")
    return value


def _limit_papers(papers: list[Any]) -> list[Any]:
    if len(papers) > MAX_IMPORT_PAPERS:
        raise ValueError(f"Maximum {MAX_IMPORT_PAPERS} papers per import")
    return papers


def parse_app_json(content: str) -> list[Any]:
    value = _load_json(content)
    if isinstance(value, list):
        return _limit_papers(value)
    if not isinstance(value, dict):
        raise ValueError("JSON must be a paper object, an array, or an object containing papers")
    if "papers" in value:
        if not isinstance(value["papers"], list):
            raise ValueError("papers must be an array")
        return _limit_papers(value["papers"])
    return [value]


def _consume_group(text: str, start: int) -> tuple[str, int]:
    pairs = {"{": "}", "(": ")"}
    opener = text[start]
    if opener not in pairs:
        raise ValueError("Expected a braced or parenthesized BibTeX entry")
    stack = [pairs[opener]]
    result: list[str] = []
    quote = False
    escaped = False
    index = start + 1
    while index < len(text):
        char = text[index]
        if escaped:
            result.append(char)
            escaped = False
        elif char == "\\":
            result.append(char)
            escaped = True
        elif char == '"':
            result.append(char)
            quote = not quote
        elif not quote and char in pairs:
            stack.append(pairs[char])
            result.append(char)
        elif not quote and char == stack[-1]:
            stack.pop()
            if not stack:
                return "".join(result), index + 1
            result.append(char)
        else:
            result.append(char)
        index += 1
    raise ValueError("Unclosed BibTeX entry")


def _top_level_comma(text: str) -> int:
    stack: list[str] = []
    quote = False
    escaped = False
    pairs = {"{": "}", "(": ")"}
    for index, char in enumerate(text):
        if escaped:
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == '"':
            quote = not quote
        elif not quote and char in pairs:
            stack.append(pairs[char])
        elif not quote and stack and char == stack[-1]:
            stack.pop()
        elif not quote and not stack and char == ",":
            return index
    return -1


def _parse_bib_fields(text: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    index = 0
    while index < len(text):
        while index < len(text) and (text[index].isspace() or text[index] == ","):
            index += 1
        if index >= len(text):
            break
        name_match = re.match(r"[A-Za-z][\w-]*", text[index:])
        if not name_match:
            raise ValueError(f"Invalid BibTeX field near {text[index:index + 20]!r}")
        name = name_match.group(0).lower()
        index += len(name_match.group(0))
        while index < len(text) and text[index].isspace():
            index += 1
        if index >= len(text) or text[index] != "=":
            raise ValueError(f"BibTeX field {name} is missing '='")
        index += 1
        while index < len(text) and text[index].isspace():
            index += 1
        if index >= len(text):
            raise ValueError(f"BibTeX field {name} is missing a value")
        if text[index] in "{(":
            value, index = _consume_group(text, index)
        elif text[index] == '"':
            index += 1
            chars: list[str] = []
            escaped = False
            while index < len(text):
                char = text[index]
                if char == '"' and not escaped:
                    index += 1
                    break
                chars.append(char)
                escaped = char == "\\" and not escaped
                if char != "\\":
                    escaped = False
                index += 1
            else:
                raise ValueError(f"Unclosed quoted value for BibTeX field {name}")
            value = "".join(chars)
        else:
            end = text.find(",", index)
            end = len(text) if end == -1 else end
            value = text[index:end].strip()
            index = end
        fields[name] = value.strip()
    return fields


_COMBINING_ACCENTS = {
    "'": "\u0301",
    '"': "\u0308",
    "`": "\u0300",
    "^": "\u0302",
    "~": "\u0303",
    "=": "\u0304",
    "c": "\u0327",
}


def _latex_to_text(value: str) -> str:
    def replace_accent(match: re.Match[str]) -> str:
        return unicodedata.normalize("NFC", match.group(2) + _COMBINING_ACCENTS[match.group(1)])

    value = re.sub(r"\{?\\(['\"`\^~=c])\{?([A-Za-z])\}?\}?", replace_accent, value)
    for escaped, plain in ((r"\&", "&"), (r"\%", "%"), (r"\_", "_"), (r"\#", "#")):
        value = value.replace(escaped, plain)
    return value.replace("{", "").replace("}", "").strip()


def _parse_authors(value: str) -> list[str]:
    authors = []
    for author in re.split(r"\s+and\s+", value, flags=re.IGNORECASE):
        author = _latex_to_text(author)
        if "," in author:
            family, given = (part.strip() for part in author.split(",", 1))
            author = f"{given} {family}".strip()
        if author:
            authors.append(author)
    return authors


def _parse_year(value: str | None) -> int | None:
    match = re.search(r"\d{4}", value or "")
    return int(match.group(0)) if match else None


def _split_keywords(value: str | list[Any] | None) -> list[str]:
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    return [item.strip() for item in re.split(r"[,;]", value or "") if item.strip()]


def parse_bibtex(content: str) -> list[dict[str, Any]]:
    papers: list[dict[str, Any]] = []
    index = 0
    while True:
        at = content.find("@", index)
        if at == -1:
            break
        type_match = re.match(r"@\s*([A-Za-z]+)\s*", content[at:])
        if not type_match:
            index = at + 1
            continue
        entry_type = type_match.group(1).lower()
        start = at + type_match.end()
        if start >= len(content) or content[start] not in "{(":
            raise ValueError(f"BibTeX entry @{entry_type} is missing an opening delimiter")
        body, index = _consume_group(content, start)
        if entry_type in {"comment", "preamble", "string"}:
            continue
        comma = _top_level_comma(body)
        if comma == -1:
            raise ValueError(f"BibTeX entry @{entry_type} is missing fields")
        citation_key = body[:comma].strip()
        fields = _parse_bib_fields(body[comma + 1 :])
        title = _latex_to_text(fields.get("title", ""))
        venue_type = {
            "article": "JOURNAL",
            "inproceedings": "CONFERENCE",
            "conference": "CONFERENCE",
        }.get(entry_type)
        arxiv_id = fields.get("eprint")
        if not venue_type:
            venue_type = "PREPRINT" if entry_type == "misc" and arxiv_id else "OTHER"
        paper = {
            "title": title,
            "authors": _parse_authors(fields.get("author", "")),
            "year": _parse_year(fields.get("year")),
            "venue": _latex_to_text(fields.get("journal") or fields.get("booktitle") or "") or None,
            "venue_type": venue_type,
            "abstract": _latex_to_text(fields.get("abstract", "")) or None,
            "doi": _latex_to_text(fields.get("doi", "")) or None,
            "url": _latex_to_text(fields.get("url", "")) or None,
            "arxiv_id": _latex_to_text(arxiv_id or "") or None,
            "tags": _split_keywords(_latex_to_text(fields.get("keywords", ""))),
            "zotero_key": citation_key or None,
        }
        papers.append(paper)
    if not papers:
        raise ValueError("No BibTeX entries found")
    return _limit_papers(papers)


def parse_csl_json(content: str) -> list[dict[str, Any]]:
    value = _load_json(content)
    items = value if isinstance(value, list) else [value]
    if not all(isinstance(item, dict) for item in items):
        raise ValueError("CSL JSON must contain objects")
    papers = []
    for item in _limit_papers(items):
        authors = []
        for author in item.get("author") or []:
            if not isinstance(author, dict):
                continue
            name = author.get("literal") or " ".join(
                part for part in (author.get("given"), author.get("family")) if part
            )
            if name:
                authors.append(name)
        issued = item.get("issued") or {}
        date_parts = issued.get("date-parts") or [] if isinstance(issued, dict) else []
        year = date_parts[0][0] if date_parts and date_parts[0] else None
        container = item.get("container-title")
        if isinstance(container, list):
            container = container[0] if container else None
        venue_type = {
            "article-journal": "JOURNAL",
            "paper-conference": "CONFERENCE",
        }.get(item.get("type"), "OTHER")
        papers.append(
            {
                "title": item.get("title") or "",
                "authors": authors,
                "year": year,
                "venue": container,
                "venue_type": venue_type,
                "abstract": item.get("abstract"),
                "doi": item.get("DOI") or item.get("doi"),
                "url": item.get("URL") or item.get("url"),
                "tags": _split_keywords(item.get("keyword")),
                "zotero_key": item.get("id"),
            }
        )
    return papers


def normalize_doi(value: str | None) -> str | None:
    if not value or not value.strip():
        return None
    normalized = value.strip().lower()
    normalized = re.sub(
        r"^(?:doi:\s*|https?://(?:dx\.)?doi\.org/)", "", normalized, flags=re.IGNORECASE
    ).strip()
    return normalized or None


def normalize_title(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(
        char.lower()
        for char in decomposed
        if not unicodedata.combining(char) and char.isalnum()
    )


def _is_empty(value: Any) -> bool:
    return value is None or value == "" or value == []


def _has_notes(paper: Mapping[str, Any]) -> bool:
    return any(not _is_empty(paper.get(field)) for field in NOTE_FIELDS)


def merge_paper(
    existing: Mapping[str, Any],
    incoming: Mapping[str, Any],
    mode: str,
    overwrite_verified_notes: bool = False,
) -> dict[str, Any]:
    if mode not in {"skip", "fill_empty", "overwrite"}:
        raise ValueError("Unknown duplicate mode")
    merged = dict(existing)
    if mode == "skip":
        return merged
    if mode == "fill_empty":
        old_had_notes = _has_notes(existing)
        for field, value in incoming.items():
            if field == "tags":
                merged[field] = list(dict.fromkeys([*(merged.get(field) or []), *(value or [])]))
            elif _is_empty(merged.get(field)) and not _is_empty(value):
                merged[field] = value
        if not old_had_notes and _has_notes(merged):
            merged["note_status"] = incoming.get("note_status", merged.get("note_status"))
            merged["uncertain_fields"] = incoming.get("uncertain_fields", [])
        return merged

    can_replace_notes = (
        existing.get("note_status") == "AI_DRAFT"
        or not _has_notes(existing)
        or overwrite_verified_notes
    )
    for field, value in incoming.items():
        if field not in NOTE_FIELDS and field not in {"note_status", "uncertain_fields"}:
            merged[field] = value
    if can_replace_notes:
        for field in NOTE_FIELDS:
            if field in incoming:
                merged[field] = incoming[field]
        merged["note_status"] = incoming.get("note_status", merged.get("note_status"))
        merged["uncertain_fields"] = incoming.get("uncertain_fields", [])
    return merged


def _canonical_app_paper(value: Any) -> tuple[dict[str, Any], list[str]]:
    if not isinstance(value, dict):
        return {"title": value}, []
    paper = dict(value)
    nested_notes = paper.get("notes")
    if isinstance(nested_notes, dict):
        paper.pop("notes")
        for key, note in nested_notes.items():
            paper[JSON_ALIASES.get(key, key)] = note
    canonical = {JSON_ALIASES.get(key, key): item for key, item in paper.items()}
    unknown = sorted(key for key in canonical if key not in PAPER_FIELDS)
    for key in unknown:
        canonical.pop(key)
    return canonical, [f"Unknown field ignored: {key}" for key in unknown]


def detect_import_format(content: str) -> str:
    text = content.strip()
    if text.startswith("@"):
        return "bibtex"
    value = _load_json(content)
    candidates = value if isinstance(value, list) else [value]
    if candidates and any(
        isinstance(item, dict) and any(key in item for key in ("type", "issued", "container-title"))
        for item in candidates
    ):
        return "csl"
    return "json"


def parse_import_rows(content: str, import_format: str = "auto") -> list[dict[str, Any]]:
    resolved = detect_import_format(content) if import_format == "auto" else import_format
    if resolved == "bibtex":
        raw_papers = parse_bibtex(content)
        source = "ZOTERO"
    elif resolved == "csl":
        raw_papers = parse_csl_json(content)
        source = "ZOTERO"
    elif resolved == "json":
        raw_papers = parse_app_json(content)
        source = "AI_JSON"
    else:
        raise ValueError("Unsupported import format")

    rows: list[dict[str, Any]] = []
    seen: dict[tuple[str, str], dict[str, Any]] = {}
    for index, raw in enumerate(raw_papers):
        canonical, warnings = _canonical_app_paper(raw) if source == "AI_JSON" else (raw, [])
        try:
            paper = PaperImport.model_validate(canonical).model_dump()
            errors = []
        except ValidationError as error:
            paper = None
            errors = [
                {"field": ".".join(str(part) for part in item["loc"]), "message": item["msg"]}
                for item in error.errors()
            ]
        note_status = "AI_DRAFT" if source == "AI_JSON" and paper and _has_notes(paper) else "MANUAL"
        duplicate = None
        if paper:
            doi = normalize_doi(paper.get("doi"))
            key = ("doi", doi) if doi else ("title", normalize_title(paper["title"]))
            if key in seen:
                previous = seen[key]
                duplicate = {
                    "kind": "batch",
                    "paper_id": None,
                    "title": previous["paper"]["title"],
                    "note_status": previous["note_status"],
                }
            else:
                seen[key] = {"paper": paper, "note_status": note_status}
        rows.append(
            {
                "index": index,
                "paper": paper,
                "errors": errors,
                "warnings": warnings,
                "note_status": note_status,
                "duplicate": duplicate,
                "source": source,
            }
        )
    return rows


def _paper_value(paper: Any, field: str) -> Any:
    return paper.get(field) if isinstance(paper, Mapping) else getattr(paper, field, None)


def _ascii_key(value: str) -> str:
    value = unicodedata.normalize("NFKD", value)
    return "".join(char for char in value if char.isascii() and char.isalnum())


def _generated_citation_key(paper: Any) -> str:
    authors = _paper_value(paper, "authors") or []
    family = authors[0].split()[-1] if authors else "paper"
    year = str(_paper_value(paper, "year") or "nd")
    title_words = re.findall(r"\w+", _paper_value(paper, "title") or "")
    title = title_words[0] if title_words else "untitled"
    return _ascii_key(f"{family}{year}{title}") or "paper"


def _bibtex_escape(value: Any) -> str:
    text = str(value)
    for char in ("{", "}", "&", "%", "_", "#"):
        text = text.replace(char, f"\\{char}")
    return text


def export_bibtex(papers: Iterable[Any]) -> str:
    items = list(papers)
    generated = [
        None if _paper_value(paper, "zotero_key") else _generated_citation_key(paper)
        for paper in items
    ]
    duplicate_counts = Counter(key for key in generated if key)
    duplicate_indexes: Counter[str] = Counter()
    used: set[str] = set()
    entries = []
    for paper, generated_key in zip(items, generated):
        key = _paper_value(paper, "zotero_key") or generated_key or "paper"
        if generated_key and duplicate_counts[generated_key] > 1:
            suffix = chr(ord("a") + duplicate_indexes[generated_key])
            duplicate_indexes[generated_key] += 1
            key = f"{generated_key}{suffix}"
        original_key = key
        suffix_index = 0
        while key in used:
            key = f"{original_key}{chr(ord('a') + suffix_index)}"
            suffix_index += 1
        used.add(key)
        venue_type = _paper_value(paper, "venue_type")
        entry_type = "article" if venue_type == "JOURNAL" else "inproceedings" if venue_type == "CONFERENCE" else "misc"
        fields = [
            ("title", _paper_value(paper, "title")),
            ("author", " and ".join(_paper_value(paper, "authors") or [])),
            ("year", _paper_value(paper, "year")),
            ("journal" if entry_type == "article" else "booktitle", _paper_value(paper, "venue")),
            ("doi", _paper_value(paper, "doi")),
            ("url", _paper_value(paper, "url")),
            ("eprint", _paper_value(paper, "arxiv_id")),
            ("abstract", _paper_value(paper, "abstract")),
            ("keywords", ", ".join(_paper_value(paper, "tags") or [])),
        ]
        rendered = [f"  {name} = {{{_bibtex_escape(value)}}}" for name, value in fields if value not in (None, "", [])]
        entries.append(f"@{entry_type}{{{key},\n" + ",\n".join(rendered) + "\n}")
    return "\n\n".join(entries) + ("\n" if entries else "")


def export_json(papers: Iterable[Any]) -> str:
    exported = []
    camel_names = {
        "venue_type": "venueType",
        "arxiv_id": "arxivId",
        "pdf_url": "pdfUrl",
        "code_url": "codeUrl",
        "reading_status": "readingStatus",
        "uncertain_fields": "uncertainFields",
        "zotero_key": "zoteroKey",
    }
    for paper in papers:
        item = {
            camel_names.get(field, field): _paper_value(paper, field)
            for field in PAPER_FIELDS
            if field not in NOTE_FIELDS and _paper_value(paper, field) is not None
        }
        item["notes"] = {
            {"future_work": "futureWork", "my_ideas": "myIdeas"}.get(field, field): _paper_value(paper, field)
            for field in NOTE_FIELDS
            if _paper_value(paper, field) not in (None, "")
        }
        exported.append(item)
    return json.dumps({"schemaVersion": "1.0", "papers": exported}, ensure_ascii=False, indent=2)
