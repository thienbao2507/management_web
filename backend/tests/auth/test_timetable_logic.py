from datetime import date

import pytest

from app.core.timetable import (
    expand_occurrences,
    find_conflicts,
    is_valid_occurrence,
    validate_entry,
)


def entry(entry_id="weekly", **changes):
    values = {
        "id": entry_id,
        "title": entry_id,
        "category": "class",
        "recurrence": "weekly",
        "weekdays": [0],
        "start_date": None,
        "end_date": None,
        "start_time": "09:00",
        "end_time": "10:00",
        "location": "A1",
        "online_url": None,
        "instructor": None,
        "semester": None,
        "notes": None,
        "color": "blue",
        "project_id": None,
        "exceptions": [],
    }
    values.update(changes)
    return values


def test_expand_weekly_with_bounds_and_once():
    entries = [
        entry("unbounded"),
        entry(
            "bounded",
            weekdays=[0, 2],
            start_date=date(2024, 1, 2),
            end_date=date(2024, 1, 5),
            start_time="11:00",
            end_time="12:00",
        ),
        entry(
            "once",
            recurrence="once",
            weekdays=[],
            start_date=date(2024, 1, 4),
            start_time="13:00",
            end_time="14:00",
        ),
    ]

    occurrences = expand_occurrences(entries, date(2024, 1, 1), date(2024, 1, 7))

    assert [(item["entry_id"], item["date"]) for item in occurrences] == [
        ("unbounded", date(2024, 1, 1)),
        ("bounded", date(2024, 1, 3)),
        ("once", date(2024, 1, 4)),
    ]


def test_cancelled_and_modified_occurrences_are_kept_and_applied():
    weekly = entry(
        exceptions=[
            {
                "occurrence_date": date(2024, 1, 1),
                "kind": "cancelled",
                "note": "Nghỉ lễ",
            },
            {
                "occurrence_date": date(2024, 1, 8),
                "kind": "modified",
                "start_time": "10:30",
                "end_time": "12:00",
                "location": "B2",
                "note": "Đổi phòng",
            },
        ]
    )

    occurrences = expand_occurrences([weekly], date(2024, 1, 1), date(2024, 1, 8))

    assert occurrences[0]["status"] == "cancelled"
    assert occurrences[0]["exception_note"] == "Nghỉ lễ"
    assert occurrences[1]["status"] == "modified"
    assert occurrences[1]["start_time"].strftime("%H:%M") == "10:30"
    assert occurrences[1]["location"] == "B2"


def test_occurrence_conflicts_ignore_cancelled_and_touching_edges():
    entries = [
        entry("base"),
        entry("touching", start_time="10:00", end_time="11:00"),
        entry("overlap", start_time="09:30", end_time="10:30"),
        entry(
            "cancelled",
            start_time="09:15",
            end_time="09:45",
            exceptions=[
                {"occurrence_date": date(2024, 1, 1), "kind": "cancelled"}
            ],
        ),
    ]

    occurrences = expand_occurrences(entries, date(2024, 1, 1), date(2024, 1, 1))
    by_id = {item["entry_id"]: item for item in occurrences}

    assert by_id["base"]["conflict_entry_ids"] == ["overlap"]
    assert by_id["touching"]["conflict_entry_ids"] == ["overlap"]
    assert by_id["cancelled"]["conflict_entry_ids"] == []


def test_find_conflicts_for_weekly_and_once_pairs():
    draft_weekly = entry("draft", weekdays=[0, 2])
    existing = [
        entry("weekly-hit", weekdays=[2], start_time="09:30", end_time="10:30"),
        entry("weekly-edge", weekdays=[0], start_time="10:00", end_time="11:00"),
        entry(
            "once-hit",
            recurrence="once",
            weekdays=[],
            start_date=date(2024, 1, 1),
            start_time="09:15",
            end_time="09:45",
        ),
    ]

    conflicts = find_conflicts(draft_weekly, existing)

    assert [(item["entry_id"], item["date"], item["weekday"]) for item in conflicts] == [
        ("weekly-hit", None, 2),
        ("once-hit", date(2024, 1, 1), None),
    ]
    assert find_conflicts(draft_weekly, existing, exclude_id="weekly-hit") == [
        conflicts[1]
    ]


def test_once_uses_weekly_exception_when_checking_conflicts():
    draft_once = entry(
        "draft-once",
        recurrence="once",
        weekdays=[],
        start_date=date(2024, 1, 1),
        start_time="11:00",
        end_time="11:30",
    )
    modified = entry(
        "modified",
        exceptions=[
            {
                "occurrence_date": date(2024, 1, 1),
                "kind": "modified",
                "start_time": "10:30",
                "end_time": "11:15",
            }
        ],
    )
    cancelled = entry(
        "cancelled",
        exceptions=[
            {"occurrence_date": date(2024, 1, 1), "kind": "cancelled"}
        ],
    )

    conflicts = find_conflicts(draft_once, [modified, cancelled])

    assert [item["entry_id"] for item in conflicts] == ["modified"]
    assert conflicts[0]["start_time"].strftime("%H:%M") == "10:30"


def test_validate_and_is_valid_occurrence():
    values = validate_entry(
        entry(
            title="  Lập trình  ",
            weekdays=[4, 0],
            location="  Phòng 1  ",
            online_url="https://example.com/room",
        )
    )

    assert values["title"] == "Lập trình"
    assert values["weekdays"] == [0, 4]
    assert values["location"] == "Phòng 1"
    assert is_valid_occurrence(values, date(2024, 1, 1))
    assert not is_valid_occurrence(values, date(2024, 1, 2))


@pytest.mark.parametrize(
    "changes",
    [
        {"start_time": "10:00", "end_time": "10:00"},
        {"start_date": date(2024, 1, 2), "end_date": date(2024, 1, 1)},
        {"online_url": "javascript:alert(1)"},
        {"online_url": "ftp://example.com/file"},
        {"online_url": "https://example.com/bad path"},
    ],
)
def test_validate_rejects_invalid_time_date_and_urls(changes):
    with pytest.raises(ValueError):
        validate_entry(entry(**changes))
