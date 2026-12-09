import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker


TEST_URL = os.getenv("TEST_AUTH_DATABASE_URL", "")
parsed = make_url(TEST_URL) if TEST_URL else None
if (
    not parsed
    or parsed.host not in {"127.0.0.1", "localhost"}
    or not (parsed.database or "").startswith("management_auth001_test_")
):
    pytest.skip(
        "TEST_AUTH_DATABASE_URL must point to the isolated local auth test database",
        allow_module_level=True,
    )

os.environ["DATABASE_URL"] = TEST_URL
os.environ["DATABASE_URL_UNPOOLED"] = TEST_URL
os.environ["AUTH_COOKIE_SECURE"] = "false"
os.environ["AUTH_REQUIRE_EMAIL_VERIFICATION"] = "true"

from app.api.v1 import auth as auth_api  # noqa: E402
from app.core.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import AuthRateLimit  # noqa: E402
from app.models.timetable import TimetableEntry, TimetableException  # noqa: E402


engine = create_engine(TEST_URL, pool_pre_ping=True)
TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@pytest.fixture(scope="module", autouse=True)
def timetable_tables():
    TimetableEntry.__table__.create(engine, checkfirst=True)
    TimetableException.__table__.create(engine, checkfirst=True)
    yield
    TimetableException.__table__.drop(engine, checkfirst=True)
    TimetableEntry.__table__.drop(engine, checkfirst=True)


@pytest.fixture
def client(monkeypatch):
    tokens: dict[str, str] = {}
    with TestingSession() as db:
        db.query(TimetableException).delete()
        db.query(TimetableEntry).delete()
        db.query(AuthRateLimit).delete()
        db.commit()

    def capture(email: str, token: str) -> str:
        tokens[email] = token
        return "sent"

    monkeypatch.setattr(auth_api, "send_verification_email", capture)
    monkeypatch.setattr(auth_api, "verification_email_configured", lambda: True)

    def override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    with TestClient(app, base_url="http://testserver") as test_client:
        test_client.verification_tokens = tokens
        yield test_client
    app.dependency_overrides.pop(get_db, None)


def preauth(ip: str) -> dict[str, str]:
    return {
        "Origin": "http://testserver",
        "X-Management-Web-Request": "1",
        "X-Forwarded-For": ip,
    }


def csrf(client: TestClient, ip: str) -> dict[str, str]:
    token = client.cookies.get("mw_csrf")
    assert token
    return {**preauth(ip), "X-CSRF-Token": token}


def register_verify_login(client: TestClient, email: str, ip: str):
    password = "valid password 12345"
    created = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Timetable User", "email": email, "password": password},
        headers=preauth(ip),
    )
    assert created.status_code == 201, created.text
    # Settings may already be loaded with email verification off (SMTP absent);
    # then no token is issued and the account can sign in directly.
    token = client.verification_tokens.get(email)
    if token is not None:
        verified = client.post(
            "/api/v1/auth/verify-email",
            json={"token": token},
            headers=preauth(ip),
        )
        assert verified.status_code == 200, verified.text
    signed_in = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
        headers=preauth(ip),
    )
    assert signed_in.status_code == 200, signed_in.text
    return signed_in.json()["user"]


def weekly_payload(**changes):
    payload = {
        "title": "Lập trình web",
        "category": "class",
        "recurrence": "weekly",
        "weekdays": [0],
        "start_date": "2024-01-01",
        "end_date": "2024-02-01",
        "start_time": "09:00",
        "end_time": "10:00",
        "location": "A1",
        "online_url": "https://example.com/class",
        "instructor": "Giảng viên A",
        "semester": "HK1",
        "notes": "Ghi chú",
        "color": "blue",
        "project_id": None,
    }
    payload.update(changes)
    return payload


def test_crud_owner_isolation_project_access_and_validation(client):
    suffix = uuid.uuid4().hex
    register_verify_login(client, f"timetable-a-{suffix}@example.com", "127.9.1.1")
    headers_a = csrf(client, "127.9.1.2")
    workspace = client.post(
        "/api/v1/workspaces", json={"name": "Không gian lịch"}, headers=headers_a
    )
    assert workspace.status_code == 201, workspace.text
    workspace_id = workspace.json()["id"]
    project = client.post(
        "/api/v1/projects",
        json={"name": "Dự án lịch", "workspace_id": workspace_id},
        headers=headers_a,
    )
    assert project.status_code == 201, project.text
    project_id = project.json()["id"]

    created = client.post(
        "/api/v1/timetable/entries",
        json=weekly_payload(project_id=project_id),
        headers=headers_a,
    )
    assert created.status_code == 201, created.text
    entry_id = created.json()["id"]
    assert created.json()["project_name"] == "Dự án lịch"
    assert created.json()["start_time"] == "09:00"

    listed = client.get(
        "/api/v1/timetable/entries",
        params={"q": "giảng VIÊN", "semester": "HK1", "category": "class"},
    )
    assert listed.status_code == 200 and [item["id"] for item in listed.json()] == [entry_id]
    patched = client.patch(
        f"/api/v1/timetable/entries/{entry_id}",
        json={"location": "B2"},
        headers=headers_a,
    )
    assert patched.status_code == 200 and patched.json()["location"] == "B2"

    exception = client.put(
        f"/api/v1/timetable/entries/{entry_id}/exceptions/2024-01-01",
        json={"kind": "cancelled", "note": "Nghỉ"},
        headers=headers_a,
    )
    assert exception.status_code == 200 and len(exception.json()["exceptions"]) == 1
    converted = client.patch(
        f"/api/v1/timetable/entries/{entry_id}",
        json={
            "recurrence": "once",
            "weekdays": [],
            "start_date": "2024-01-03",
            "end_date": None,
        },
        headers=headers_a,
    )
    assert converted.status_code == 200, converted.text
    assert converted.json()["exceptions"] == []

    with TestClient(app, base_url="http://testserver") as client_b:
        client_b.verification_tokens = client.verification_tokens
        register_verify_login(
            client_b, f"timetable-b-{suffix}@example.com", "127.9.1.3"
        )
        headers_b = csrf(client_b, "127.9.1.4")
        assert client_b.get(f"/api/v1/timetable/entries/{entry_id}").status_code == 404
        assert client_b.patch(
            f"/api/v1/timetable/entries/{entry_id}",
            json={"title": "Không được sửa"},
            headers=headers_b,
        ).status_code == 404
        assert client_b.delete(
            f"/api/v1/timetable/entries/{entry_id}", headers=headers_b
        ).status_code == 404
        assert client_b.get("/api/v1/timetable/entries").json() == []
        denied_project = client_b.post(
            "/api/v1/timetable/entries",
            json=weekly_payload(project_id=project_id),
            headers=headers_b,
        )
        assert denied_project.status_code == 404
        assert denied_project.json()["detail"] == "Không tìm thấy dự án"

    for changes in (
        {"start_time": "10:00", "end_time": "10:00"},
        {"start_date": "2024-02-02", "end_date": "2024-02-01"},
        {"online_url": "javascript:alert(1)"},
    ):
        invalid = client.post(
            "/api/v1/timetable/entries",
            json=weekly_payload(**changes),
            headers=headers_a,
        )
        assert invalid.status_code == 422, invalid.text

    assert client.delete(
        f"/api/v1/timetable/entries/{entry_id}", headers=headers_a
    ).status_code == 204


def test_exceptions_occurrences_and_conflict_check(client):
    suffix = uuid.uuid4().hex
    register_verify_login(client, f"timetable-c-{suffix}@example.com", "127.9.2.1")
    headers = csrf(client, "127.9.2.2")

    first = client.post(
        "/api/v1/timetable/entries", json=weekly_payload(), headers=headers
    )
    second = client.post(
        "/api/v1/timetable/entries",
        json=weekly_payload(
            title="Thực hành", start_time="09:30", end_time="10:30", color="green"
        ),
        headers=headers,
    )
    once = client.post(
        "/api/v1/timetable/entries",
        json=weekly_payload(
            title="Họp một lần",
            recurrence="once",
            weekdays=[],
            start_date="2024-01-01",
            end_date=None,
            start_time="10:30",
            end_time="11:00",
        ),
        headers=headers,
    )
    assert first.status_code == second.status_code == once.status_code == 201
    first_id, second_id = first.json()["id"], second.json()["id"]

    invalid_date = client.put(
        f"/api/v1/timetable/entries/{first_id}/exceptions/2024-01-02",
        json={"kind": "cancelled"},
        headers=headers,
    )
    assert invalid_date.status_code == 422
    cancelled = client.put(
        f"/api/v1/timetable/entries/{first_id}/exceptions/2024-01-01",
        json={"kind": "cancelled", "note": "Nghỉ lễ"},
        headers=headers,
    )
    assert cancelled.status_code == 200
    day = client.get(
        "/api/v1/timetable/occurrences",
        params={"start": "2024-01-01", "end": "2024-01-01"},
    )
    assert day.status_code == 200, day.text
    by_id = {item["entry_id"]: item for item in day.json()}
    assert by_id[first_id]["status"] == "cancelled"
    assert by_id[first_id]["conflict_entry_ids"] == []
    assert by_id[second_id]["conflict_entry_ids"] == []

    modified = client.put(
        f"/api/v1/timetable/entries/{first_id}/exceptions/2024-01-08",
        json={
            "kind": "modified",
            "start_time": "09:45",
            "end_time": "11:00",
            "location": "C3",
        },
        headers=headers,
    )
    assert modified.status_code == 200, modified.text
    next_week = client.get(
        "/api/v1/timetable/occurrences",
        params={"start": "2024-01-08", "end": "2024-01-08"},
    ).json()
    by_id = {item["entry_id"]: item for item in next_week}
    assert by_id[first_id]["status"] == "modified"
    assert by_id[first_id]["start_time"] == "09:45"
    assert by_id[first_id]["conflict_entry_ids"] == [second_id]
    assert by_id[second_id]["conflict_entry_ids"] == [first_id]

    restored = client.delete(
        f"/api/v1/timetable/entries/{first_id}/exceptions/2024-01-08",
        headers=headers,
    )
    assert restored.status_code == 200
    assert [item["occurrence_date"] for item in restored.json()["exceptions"]] == [
        "2024-01-01"
    ]

    draft = weekly_payload(title="Bản nháp", start_time="09:15", end_time="09:45")
    conflicts = client.post(
        "/api/v1/timetable/conflicts/check", json=draft, headers=headers
    )
    assert conflicts.status_code == 200, conflicts.text
    assert {item["entry_id"] for item in conflicts.json()["conflicts"]} == {
        first_id,
        second_id,
    }
    excluded = client.post(
        "/api/v1/timetable/conflicts/check",
        json={**draft, "exclude_entry_id": first_id},
        headers=headers,
    )
    assert [item["entry_id"] for item in excluded.json()["conflicts"]] == [second_id]
    no_conflict = client.post(
        "/api/v1/timetable/conflicts/check",
        json=weekly_payload(title="Không trùng", start_time="12:00", end_time="13:00"),
        headers=headers,
    )
    assert no_conflict.json() == {"conflicts": []}

    invalid_range = client.get(
        "/api/v1/timetable/occurrences",
        params={"start": "2024-02-01", "end": "2024-01-01"},
    )
    assert invalid_range.status_code == 422
