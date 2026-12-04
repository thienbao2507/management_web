import json
from types import SimpleNamespace

import pytest

from app.core.research_import import (
    export_bibtex,
    export_json,
    merge_paper,
    normalize_doi,
    normalize_title,
    parse_app_json,
    parse_bibtex,
    parse_csl_json,
    parse_import_rows,
)
from app.core.research_reading_plan import (
    match_reading_plan_item,
    normalize_arxiv,
    parse_reading_plan_rows,
)


def test_app_json_accepts_fence_and_single_object_and_rejects_bad_json():
    assert parse_app_json('```json\n{"title": "Paper"}\n```') == [{"title": "Paper"}]
    assert parse_app_json('{"title": "Single"}') == [{"title": "Single"}]
    with pytest.raises(ValueError, match="Invalid JSON"):
        parse_app_json("{broken")


def test_json_rows_report_unknown_fields_and_keep_valid_rows():
    rows = parse_import_rows(
        json.dumps(
            [
                {"title": "Valid", "unknown": "ignored"},
                {"title": ""},
                {"title": "Also valid", "notes": {"problem": "Problem"}},
            ]
        )
    )
    assert rows[0]["paper"]["title"] == "Valid"
    assert "unknown" in rows[0]["warnings"][0]
    assert rows[1]["paper"] is None
    assert rows[1]["errors"][0]["field"] == "title"
    assert rows[2]["paper"]["problem"] == "Problem"
    assert rows[2]["note_status"] == "AI_DRAFT"


def test_import_rejects_more_than_200_papers():
    with pytest.raises(ValueError, match="Maximum 200"):
        parse_import_rows(json.dumps([{"title": str(index)} for index in range(201)]))


def test_reading_plan_maps_all_fields_from_fenced_json():
    rows = parse_reading_plan_rows(
        """```json
        {"schemaVersion":"1.0-reading-plan","papers":[{
          "title":"Paper","doi":"10.1/paper","arxivId":"2106.09685v2","url":"https://example.test",
          "order":1,"phase":"WEEK_1","targetPass":"PASS_2","estimatedMinutes":45,
          "readFor":"Method","reason":"Core paper","dependsOn":["Earlier"],"priority":1,"relevance":5
        }]}
        ```"""
    )
    item = rows[0]["item"]
    assert set(item) == {
        "title", "doi", "arxiv_id", "url", "reading_order", "reading_phase",
        "target_pass", "estimated_minutes", "read_for", "reading_reason",
        "depends_on", "priority", "relevance",
    }
    assert item["reading_order"] == 1
    assert item["reading_reason"] == "Core paper"


def test_reading_plan_file_and_row_errors_warnings_and_duplicates():
    with pytest.raises(ValueError, match="schemaVersion"):
        parse_reading_plan_rows('{"schemaVersion":"2.0","papers":[]}')
    rows = parse_reading_plan_rows(
        json.dumps(
            [
                {"title": "", "unknown": True},
                {"title": "First", "arxivId": "arXiv:2106.09685v2"},
                {"title": "Other", "arxivId": "https://arxiv.org/abs/2106.09685"},
                {"title": "First"},
            ]
        )
    )
    assert rows[0]["item"] is None and rows[0]["action"] == "error"
    assert rows[0]["warnings"] == ["Unknown field ignored: unknown"]
    assert rows[1]["action"] == "create"
    assert rows[2]["errors"][0]["message"] == "Trùng với dòng #2"
    assert rows[3]["errors"][0]["message"] == "Trùng với dòng #2"
    assert normalize_arxiv("arXiv:2106.09685v2") == "2106.09685"
    assert normalize_arxiv("https://arxiv.org/pdf/2106.09685.pdf") == "2106.09685"


def test_reading_plan_matching_order_and_regular_import_guard():
    papers = [
        {"id": "doi", "title": "Different", "doi": "10.1/X"},
        SimpleNamespace(id="arxiv", title="Arxiv", arxiv_id="2106.09685v4"),
        SimpleNamespace(id="title", title="Cà phê", title_normalized="caphe"),
    ]
    assert match_reading_plan_item({"title": "X", "doi": "doi:10.1/x"}, papers)[1] == "doi"
    assert match_reading_plan_item(
        {"title": "X", "arxiv_id": "https://arxiv.org/abs/2106.09685"}, papers
    )[1] == "arxiv"
    assert match_reading_plan_item({"title": "Ca-phe"}, papers)[1] == "title"
    with pytest.raises(ValueError, match="Đây là kế hoạch đọc"):
        parse_import_rows('{"schemaVersion":"1.0-reading-plan","papers":[]}')


def test_normalization_and_batch_duplicates():
    assert normalize_doi(" DOI: 10.1000/ABC ") == "10.1000/abc"
    assert normalize_doi("http://dx.doi.org/10.2/X") == "10.2/x"
    assert normalize_title("  Cà-phê: Học!  ") == "caphehoc"
    rows = parse_import_rows(
        json.dumps(
            [
                {"title": "First", "doi": "https://doi.org/10.1/X"},
                {"title": "Other", "doi": "doi:10.1/x"},
                {"title": "Cà phê"},
                {"title": "Ca-phe"},
            ]
        )
    )
    assert rows[1]["duplicate"]["kind"] == "batch"
    assert rows[3]["duplicate"]["kind"] == "batch"


@pytest.mark.parametrize("protected_status", ["VERIFIED", "MANUAL"])
def test_merge_modes_and_protected_notes(protected_status):
    existing = {
        "title": "Old",
        "venue": None,
        "tags": ["old"],
        "notes": "Keep",
        "note_status": protected_status,
        "uncertain_fields": ["notes"],
    }
    incoming = {
        "title": "New",
        "venue": "Venue",
        "tags": ["new"],
        "notes": "Replace",
        "note_status": "AI_DRAFT",
        "uncertain_fields": [],
    }
    assert merge_paper(existing, incoming, "skip") == existing
    filled = merge_paper(existing, incoming, "fill_empty")
    assert filled["title"] == "Old"
    assert filled["venue"] == "Venue"
    assert filled["tags"] == ["old", "new"]
    overwritten = merge_paper(existing, incoming, "overwrite")
    assert overwritten["title"] == "New"
    assert overwritten["notes"] == "Keep"
    forced = merge_paper(existing, incoming, "overwrite", True)
    assert forced["notes"] == "Replace"
    assert forced["note_status"] == "AI_DRAFT"


def test_bibtex_parses_multiple_entries_nested_values_authors_accents_and_ignores_directives():
    papers = parse_bibtex(
        r'''
        @string{journalName = "Ignored"}
        @comment{This entry is ignored}
        @article{first,
          title = {A {Nested} Title},
          author = {Nguyen, An and M{\"u}ller, Binh},
          year = 2024,
          journal = {Journal},
          doi = {10.1/ABC},
          keywords = {one; two}
        }
        @inproceedings{second,
          title = "Conference Paper",
          author = "Doe, Jane",
          year = 2023,
          booktitle = {Proceedings}
        }
        '''
    )
    assert len(papers) == 2
    assert papers[0]["title"] == "A Nested Title"
    assert papers[0]["authors"] == ["An Nguyen", "Binh Müller"]
    assert papers[0]["tags"] == ["one", "two"]
    assert papers[0]["venue_type"] == "JOURNAL"
    assert papers[1]["venue_type"] == "CONFERENCE"


def test_csl_json_and_exports_round_trip():
    csl = json.dumps(
        [
            {
                "id": "key",
                "type": "article-journal",
                "title": "CSL Paper",
                "author": [{"given": "Jane", "family": "Doe"}],
                "issued": {"date-parts": [[2025, 1, 1]]},
                "container-title": "Journal",
                "DOI": "10.2/CSL",
                "keyword": "alpha, beta",
            }
        ]
    )
    paper = parse_csl_json(csl)[0]
    assert paper["authors"] == ["Jane Doe"]
    assert paper["year"] == 2025
    assert paper["venue_type"] == "JOURNAL"

    source = {
        **paper,
        "tags": ["alpha", "beta"],
        "reading_status": "TO_READ",
        "indexing": "UNKNOWN",
        "priority": 2,
        "uncertain_fields": [],
        "notes": "A note",
    }
    exported_json = export_json([source])
    round_trip = parse_import_rows(exported_json)
    assert round_trip[0]["paper"]["title"] == "CSL Paper"
    assert round_trip[0]["paper"]["notes"] == "A note"

    duplicate_sources = [
        {**source, "zotero_key": None},
        {**source, "zotero_key": None},
    ]
    bibtex = export_bibtex(duplicate_sources)
    assert "Doe2025CSLa" in bibtex and "Doe2025CSLb" in bibtex
    assert "@article{" in bibtex
    reparsed = parse_bibtex(bibtex)
    assert [item["title"] for item in reparsed] == ["CSL Paper", "CSL Paper"]

    escaped = export_bibtex([{**source, "title": "A & B_{x}%#"}])
    assert r"A \& B\_\{x\}\%\#" in escaped
