from collections.abc import Mapping
from datetime import date, datetime, time, timedelta
from urllib.parse import urlsplit


CATEGORIES = {"class", "lab", "meeting", "self_study", "other"}
RECURRENCES = {"weekly", "once"}
COLORS = {"blue", "green", "amber", "red", "violet", "pink", "teal", "slate"}
OPTIONAL_TEXT_LIMITS = {
    "location": 200,
    "instructor": 200,
    "semester": 100,
    "notes": 5000,
}


def _value(item, key: str, default=None):
    return item.get(key, default) if isinstance(item, Mapping) else getattr(item, key, default)


def _date(value, field: str) -> date | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        raise ValueError(f"{field} phải có định dạng YYYY-MM-DD")
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError(f"{field} phải có định dạng YYYY-MM-DD") from None


def _time(value, field: str) -> time:
    if isinstance(value, time) and not isinstance(value, datetime):
        if value.second == 0 and value.microsecond == 0:
            return value.replace(second=0, microsecond=0)
    elif isinstance(value, str):
        try:
            return datetime.strptime(value, "%H:%M").time()
        except ValueError:
            pass
    raise ValueError(f"{field} phải có định dạng HH:MM")


def _optional_text(value, field: str, limit: int) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"{field} phải là chuỗi")
    value = value.strip()
    if not value:
        return None
    if len(value) > limit:
        raise ValueError(f"{field} không được vượt quá {limit} ký tự")
    return value


def validate_entry(entry) -> dict:
    title = _value(entry, "title")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("Tiêu đề là bắt buộc")
    title = title.strip()
    if len(title) > 200:
        raise ValueError("Tiêu đề không được vượt quá 200 ký tự")

    category = _value(entry, "category")
    recurrence = _value(entry, "recurrence")
    color = _value(entry, "color")
    if category not in CATEGORIES:
        raise ValueError("Loại lịch không hợp lệ")
    if recurrence not in RECURRENCES:
        raise ValueError("Kiểu lặp không hợp lệ")
    if color not in COLORS:
        raise ValueError("Màu lịch không hợp lệ")

    weekdays = _value(entry, "weekdays", [])
    if not isinstance(weekdays, list) or any(
        isinstance(day, bool) or not isinstance(day, int) or day < 0 or day > 6
        for day in weekdays
    ):
        raise ValueError("Thứ trong tuần phải là số từ 0 đến 6")
    if len(weekdays) != len(set(weekdays)):
        raise ValueError("Thứ trong tuần không được trùng")
    weekdays = sorted(weekdays)

    start_date = _date(_value(entry, "start_date"), "start_date")
    end_date = _date(_value(entry, "end_date"), "end_date")
    if recurrence == "weekly" and not weekdays:
        raise ValueError("Lịch hàng tuần phải có ít nhất một thứ")
    if recurrence == "once":
        if weekdays:
            raise ValueError("Lịch một lần không được có thứ lặp")
        if start_date is None:
            raise ValueError("Lịch một lần phải có ngày diễn ra")
        if end_date is not None:
            raise ValueError("Lịch một lần không được có ngày kết thúc")
    if start_date is not None and end_date is not None and end_date < start_date:
        raise ValueError("Ngày kết thúc phải từ ngày bắt đầu trở đi")

    start_time = _time(_value(entry, "start_time"), "start_time")
    end_time = _time(_value(entry, "end_time"), "end_time")
    if end_time <= start_time:
        raise ValueError("Giờ kết thúc phải sau giờ bắt đầu")

    values = {
        "title": title,
        "category": category,
        "recurrence": recurrence,
        "weekdays": weekdays,
        "start_date": start_date,
        "end_date": end_date,
        "start_time": start_time,
        "end_time": end_time,
        "color": color,
    }
    for field, limit in OPTIONAL_TEXT_LIMITS.items():
        values[field] = _optional_text(_value(entry, field), field, limit)

    online_url = _optional_text(_value(entry, "online_url"), "online_url", 1000)
    if online_url is not None:
        parsed = urlsplit(online_url)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or any(character.isspace() for character in online_url)
        ):
            raise ValueError("Liên kết trực tuyến phải là URL http/https hợp lệ")
    values["online_url"] = online_url

    project_id = _value(entry, "project_id")
    if project_id is not None:
        if not isinstance(project_id, str) or not project_id.strip():
            raise ValueError("project_id không hợp lệ")
        project_id = project_id.strip()
    values["project_id"] = project_id
    return values


def is_valid_occurrence(entry, occurrence_date: date) -> bool:
    occurrence_date = _date(occurrence_date, "occurrence_date")
    if _value(entry, "recurrence") != "weekly":
        return False
    if occurrence_date.weekday() not in _value(entry, "weekdays", []):
        return False
    start_date = _date(_value(entry, "start_date"), "start_date")
    end_date = _date(_value(entry, "end_date"), "end_date")
    return not (
        (start_date is not None and occurrence_date < start_date)
        or (end_date is not None and occurrence_date > end_date)
    )


def _exception_on(entry, occurrence_date: date):
    return next(
        (
            exception
            for exception in (_value(entry, "exceptions", []) or [])
            if _date(_value(exception, "occurrence_date"), "occurrence_date")
            == occurrence_date
        ),
        None,
    )


def _occurrence_values(entry, occurrence_date: date):
    start_time = _time(_value(entry, "start_time"), "start_time")
    end_time = _time(_value(entry, "end_time"), "end_time")
    location = _value(entry, "location")
    status = "normal"
    note = None
    exception = _exception_on(entry, occurrence_date)
    if exception is not None:
        status = _value(exception, "kind")
        note = _value(exception, "note")
        if status == "modified":
            start_time = (
                _time(_value(exception, "start_time"), "start_time")
                if _value(exception, "start_time") is not None
                else start_time
            )
            end_time = (
                _time(_value(exception, "end_time"), "end_time")
                if _value(exception, "end_time") is not None
                else end_time
            )
            if _value(exception, "location") is not None:
                location = _value(exception, "location")
    return start_time, end_time, location, status, note


def _overlaps(start_a: time, end_a: time, start_b: time, end_b: time) -> bool:
    return start_a < end_b and start_b < end_a


def expand_occurrences(entries, start: date, end: date) -> list[dict]:
    start = _date(start, "start")
    end = _date(end, "end")
    if end < start:
        raise ValueError("Ngày kết thúc phải từ ngày bắt đầu trở đi")

    occurrences = []
    for entry in entries:
        if _value(entry, "recurrence") == "once":
            dates = [_date(_value(entry, "start_date"), "start_date")]
        else:
            dates = []
            current = start
            while current <= end:
                if is_valid_occurrence(entry, current):
                    dates.append(current)
                current += timedelta(days=1)
        for occurrence_date in dates:
            if occurrence_date is None or occurrence_date < start or occurrence_date > end:
                continue
            start_time, end_time, location, status, note = _occurrence_values(
                entry, occurrence_date
            )
            occurrences.append(
                {
                    "entry_id": str(_value(entry, "id")),
                    "date": occurrence_date,
                    "start_time": start_time,
                    "end_time": end_time,
                    "location": location,
                    "status": status,
                    "exception_note": note,
                    "conflict_entry_ids": [],
                }
            )

    for index, occurrence in enumerate(occurrences):
        if occurrence["status"] == "cancelled":
            continue
        for other in occurrences[index + 1 :]:
            if (
                other["status"] != "cancelled"
                and occurrence["date"] == other["date"]
                and _overlaps(
                    occurrence["start_time"],
                    occurrence["end_time"],
                    other["start_time"],
                    other["end_time"],
                )
            ):
                occurrence["conflict_entry_ids"].append(other["entry_id"])
                other["conflict_entry_ids"].append(occurrence["entry_id"])
    for occurrence in occurrences:
        occurrence["conflict_entry_ids"] = sorted(set(occurrence["conflict_entry_ids"]))
    return sorted(occurrences, key=lambda item: (item["date"], item["start_time"]))


def _shared_weekdays(first, second) -> list[int]:
    shared = sorted(set(_value(first, "weekdays", [])) & set(_value(second, "weekdays", [])))
    starts = [
        value
        for value in (
            _date(_value(first, "start_date"), "start_date"),
            _date(_value(second, "start_date"), "start_date"),
        )
        if value is not None
    ]
    ends = [
        value
        for value in (
            _date(_value(first, "end_date"), "end_date"),
            _date(_value(second, "end_date"), "end_date"),
        )
        if value is not None
    ]
    lower = max(starts) if starts else None
    upper = min(ends) if ends else None
    if lower is not None and upper is not None:
        if lower > upper:
            return []
        return [day for day in shared if lower + timedelta(days=(day - lower.weekday()) % 7) <= upper]
    return shared


def _conflict_item(entry, *, occurrence_date=None, weekday=None, start_time=None, end_time=None):
    return {
        "entry_id": str(_value(entry, "id")),
        "title": _value(entry, "title"),
        "date": occurrence_date,
        "weekday": weekday,
        "start_time": start_time or _time(_value(entry, "start_time"), "start_time"),
        "end_time": end_time or _time(_value(entry, "end_time"), "end_time"),
    }


def find_conflicts(draft, entries, exclude_id=None) -> list[dict]:
    draft = validate_entry(draft)
    conflicts = []
    draft_start, draft_end = draft["start_time"], draft["end_time"]
    for entry in entries:
        if exclude_id is not None and str(_value(entry, "id")) == str(exclude_id):
            continue
        recurrence = _value(entry, "recurrence")
        entry_start = _time(_value(entry, "start_time"), "start_time")
        entry_end = _time(_value(entry, "end_time"), "end_time")

        if draft["recurrence"] == recurrence == "weekly":
            if _overlaps(draft_start, draft_end, entry_start, entry_end):
                for weekday in _shared_weekdays(draft, entry):
                    conflicts.append(_conflict_item(entry, weekday=weekday))
        elif draft["recurrence"] == recurrence == "once":
            occurrence_date = _date(_value(entry, "start_date"), "start_date")
            if draft["start_date"] == occurrence_date and _overlaps(
                draft_start, draft_end, entry_start, entry_end
            ):
                conflicts.append(_conflict_item(entry, occurrence_date=occurrence_date))
        else:
            weekly, once = (draft, entry) if draft["recurrence"] == "weekly" else (entry, draft)
            occurrence_date = _date(_value(once, "start_date"), "start_date")
            if not is_valid_occurrence(weekly, occurrence_date):
                continue
            weekly_start, weekly_end, _, status, _ = _occurrence_values(weekly, occurrence_date)
            once_start = _time(_value(once, "start_time"), "start_time")
            once_end = _time(_value(once, "end_time"), "end_time")
            if status != "cancelled" and _overlaps(
                weekly_start, weekly_end, once_start, once_end
            ):
                response_start, response_end = (
                    (entry_start, entry_end)
                    if recurrence == "once"
                    else (weekly_start, weekly_end)
                )
                conflicts.append(
                    _conflict_item(
                        entry,
                        occurrence_date=occurrence_date,
                        start_time=response_start,
                        end_time=response_end,
                    )
                )
        if len(conflicts) >= 20:
            break
    return conflicts[:20]
