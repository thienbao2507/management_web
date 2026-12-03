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

from app.api.v1 import auth as auth_api  # noqa: E402
from app.core.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import AuthRateLimit  # noqa: E402
from app.models.research import ResearchIdea, ResearchIdeaPaper, ResearchPaper  # noqa: E402
from app.models.user import User  # noqa: E402


engine = create_engine(TEST_URL, pool_pre_ping=True)
TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@pytest.fixture
def client(monkeypatch):
    tokens: dict[str, str] = {}
    with TestingSession() as db:
        db.query(ResearchIdeaPaper).delete()
        db.query(ResearchIdea).delete()
        db.query(ResearchPaper).delete()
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
        json={"display_name": "Research User", "email": email, "password": password},
        headers=preauth(ip),
    )
    assert created.status_code == 201, created.text
    verified = client.post(
        "/api/v1/auth/verify-email",
        json={"token": client.verification_tokens[email]},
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


def make_admin(user_id: str) -> None:
    with TestingSession() as db:
        db.query(User).filter(User.id == user_id).update({User.role: "admin"})
        db.commit()


def test_non_admin_is_forbidden_on_every_research_endpoint(client):
    email = f"research-member-{uuid.uuid4().hex}@example.com"
    register_verify_login(client, email, "127.8.0.1")
    headers = csrf(client, "127.8.0.2")
    calls = [
        ("get", "/api/v1/research/papers", None),
        ("post", "/api/v1/research/papers", {"title": "Paper"}),
        ("get", "/api/v1/research/papers/missing", None),
        ("patch", "/api/v1/research/papers/missing", {"title": "Paper"}),
        ("delete", "/api/v1/research/papers/missing", None),
        ("post", "/api/v1/research/papers/missing/verify", None),
        ("post", "/api/v1/research/import/preview", {"format": "json", "content": "[]"}),
        ("post", "/api/v1/research/import/commit", {"format": "json", "content": "[]", "rows": []}),
        ("post", "/api/v1/research/export", {"paper_ids": ["missing"], "format": "json"}),
        ("get", "/api/v1/research/ideas", None),
        ("post", "/api/v1/research/ideas", {"title": "Idea", "paper_ids": []}),
        ("patch", "/api/v1/research/ideas/missing", {"title": "Idea"}),
        ("delete", "/api/v1/research/ideas/missing", None),
    ]
    for method, path, body in calls:
        response = getattr(client, method)(path, json=body, headers=headers) if body is not None else getattr(client, method)(path, headers=headers)
        assert response.status_code == 403, (method, path, response.text)
        assert response.json()["detail"] == "Admin access required"


def test_admin_research_workflow_and_owner_isolation(client):
    suffix = uuid.uuid4().hex
    admin_a = register_verify_login(client, f"research-a-{suffix}@example.com", "127.8.1.1")
    make_admin(admin_a["id"])
    headers_a = csrf(client, "127.8.1.2")

    created = client.post(
        "/api/v1/research/papers",
        json={"title": "Original", "doi": "10.1234/Test", "zotero_key": "original"},
        headers=headers_a,
    )
    assert created.status_code == 201, created.text
    paper_id = created.json()["id"]

    with TestClient(app, base_url="http://testserver") as client_b:
        client_b.verification_tokens = client.verification_tokens
        admin_b = register_verify_login(
            client_b, f"research-b-{suffix}@example.com", "127.8.1.3"
        )
        make_admin(admin_b["id"])
        assert client_b.get(f"/api/v1/research/papers/{paper_id}").status_code == 404

    content = (
        '{"schemaVersion":"1.0","papers":[{"title":"Imported","doi":"doi:10.1234/test",'
        '"venue":"Venue","tags":["new"],"notes":{"notes":"Draft"},'
        '"uncertainFields":["notes"]}]}'
    )
    preview = client.post(
        "/api/v1/research/import/preview",
        json={"format": "auto", "content": content},
        headers=headers_a,
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["rows"][0]["duplicate"]["kind"] == "doi"

    def commit(mode: str, overwrite_notes: bool = False):
        return client.post(
            "/api/v1/research/import/commit",
            json={
                "format": "json",
                "content": content,
                "rows": [
                    {
                        "index": 0,
                        "include": True,
                        "duplicate_mode": mode,
                        "overwrite_verified_notes": overwrite_notes,
                    }
                ],
            },
            headers=headers_a,
        )

    skipped = commit("skip")
    assert skipped.status_code == 200 and skipped.json()["skipped"] == 1
    filled = commit("fill_empty")
    assert filled.status_code == 200 and filled.json()["updated"] == 1
    verified = client.post(f"/api/v1/research/papers/{paper_id}/verify", headers=headers_a)
    assert verified.status_code == 200
    assert verified.json()["note_status"] == "VERIFIED"
    assert verified.json()["uncertain_fields"] == []

    protected = commit("overwrite")
    assert protected.status_code == 200 and protected.json()["updated"] == 1
    detail = client.get(f"/api/v1/research/papers/{paper_id}").json()
    assert detail["title"] == "Imported"
    assert detail["notes"] == "Draft"

    changed_content = content.replace('"Draft"', '"Forced"')
    forced = client.post(
        "/api/v1/research/import/commit",
        json={
            "format": "json",
            "content": changed_content,
            "rows": [{"index": 0, "include": True, "duplicate_mode": "overwrite", "overwrite_verified_notes": True}],
        },
        headers=headers_a,
    )
    assert forced.status_code == 200
    assert client.get(f"/api/v1/research/papers/{paper_id}").json()["notes"] == "Forced"

    idea = client.post(
        "/api/v1/research/ideas",
        json={"title": "Idea", "paper_ids": [paper_id], "source_field": "future_work"},
        headers=headers_a,
    )
    assert idea.status_code == 201, idea.text
    assert idea.json()["paper_ids"] == [paper_id]
    idea_id = idea.json()["id"]
    patched = client.patch(
        f"/api/v1/research/ideas/{idea_id}",
        json={"status": "EXPLORING"},
        headers=headers_a,
    )
    assert patched.status_code == 200 and patched.json()["status"] == "EXPLORING"

    for export_format in ("json", "bibtex"):
        exported = client.post(
            "/api/v1/research/export",
            json={"paper_ids": [paper_id], "format": export_format},
            headers=headers_a,
        )
        assert exported.status_code == 200, exported.text
        assert "attachment" in exported.headers["content-disposition"]

    deleted = client.delete(f"/api/v1/research/ideas/{idea_id}", headers=headers_a)
    assert deleted.status_code == 204
