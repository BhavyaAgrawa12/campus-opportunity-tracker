from contextlib import contextmanager

from fastapi import Request
from pydantic import ValidationError
import pytest
from sqlalchemy import select

from app.api.routes.auth import _extract_client_ip
from app.core.database import get_db
from app.core.scheduler import scraper_scheduler
from app.main import app
from app.models.user import User
from app.schemas.application import ApplicationUpdate
from app.schemas.auth import UserUpdate
from app.schemas.opportunity import OpportunityCreate, OpportunityUpdate
from test_saved_applications import _register, _headers, _create_opp


def test_login_uses_server_resolved_peer():
    request = Request({"type": "http", "client": ("192.0.2.1", 443),
                       "headers": [(b"x-forwarded-for", b"198.51.100.1")]})
    assert _extract_client_ip(request) == "192.0.2.1"


def test_inactive_account_cannot_start_session(client):
    email = "inactive@example.com"
    _register(client, email)
    with contextmanager(app.dependency_overrides[get_db])() as db:
        db.scalar(select(User).where(User.email == email)).is_active = False
        db.commit()
    client.cookies.clear()
    response = client.post("/api/auth/login", json={"email": email, "password": "secure-test-secret123!"})
    assert response.status_code == 401
    assert "set-cookie" not in response.headers


def test_public_scraper_summary_omits_internal_details(client, monkeypatch):
    monkeypatch.setattr(scraper_scheduler, "_last_run_summary", [
        {"source": "example", "status": "error", "error": "internal details"}])
    summary = client.get("/api/scrapers/status").json()["last_run_summary"]
    assert summary == [{"source": "example", "status": "error"}]


def test_reloaded_application_contains_its_listing(client):
    headers = _headers(_register(client, role="admin"))
    opp = _create_opp(client, headers)
    created = client.post("/api/applications", json={"opportunity_id": opp["id"]}, headers=headers)
    assert created.status_code == 201
    listed = client.get("/api/applications", headers=headers).json()
    assert listed[0]["opportunity"]["title"] == opp["title"]
    assert listed[0]["opportunity"]["id"] == opp["id"]


def test_profile_patch_handles_omitted_and_null_fields():
    assert UserUpdate(location=None).model_dump(exclude_unset=True) == {"location": None}
    for key in ("skills", "name"):
        with pytest.raises(ValidationError):
            UserUpdate(**{key: None})


def test_application_patch_allows_clearing_notes_only():
    assert ApplicationUpdate(notes=None).model_dump(exclude_unset=True) == {"notes": None}
    with pytest.raises(ValidationError):
        ApplicationUpdate(status=None)


def test_opportunity_patch_preserves_required_columns():
    assert OpportunityUpdate(deadline=None).model_dump(exclude_unset=True) == {"deadline": None}
    for key in ("title", "organization", "source", "category", "skills", "status", "application_url"):
        with pytest.raises(ValidationError):
            OpportunityUpdate(**{key: None})


def test_new_listing_requires_a_usable_application_link():
    fields = dict(title="Engineer", organization="Example", category="job", source="manual")
    for update in ({}, {"application_url": "  "}):
        with pytest.raises(ValidationError):
            OpportunityCreate(**fields, **update)
