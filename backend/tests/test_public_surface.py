def test_xml_content_types_rejected(client):
    for kind in ("text/xml", "application/xml; charset=utf-8", "application/soap+xml"):
        response = client.post("/api/auth/login", content="<document/>", headers={"Content-Type": kind})
        assert response.status_code == 415


def test_registration_error_omits_submitted_password(client):
    response = client.post("/api/auth/register", json={"email": "invalid", "password": "secret"})
    assert response.status_code == 422
    assert "secret" not in response.text
    assert all("input" not in error for error in response.json()["detail"])


def test_listing_audit_records_actor_and_target(client):
    from contextlib import contextmanager
    from sqlalchemy import select
    from app.api.deps import get_db
    from app.main import app
    from app.models.admin_action import AdminAction
    from test_saved_applications import _register, _create_opp, _headers
    headers = _headers(_register(client, role="admin"))
    actor = client.get("/api/auth/me", headers=headers).json()["id"]
    listing = _create_opp(client, headers)
    with contextmanager(app.dependency_overrides[get_db])() as db:
        event = db.scalar(select(AdminAction).where(AdminAction.target == listing["id"]))
        assert str(event.actor_id) == actor
        assert event.action == "listing.create"


def test_scraper_controls_require_admin(client):
    from test_saved_applications import _register, _headers
    path = "/api/scrapers/controls"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=_headers(_register(client))).status_code == 403
    response = client.get(path, headers=_headers(_register(client, role="admin")))
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    assert set(response.json()) == {"refresh", "logs", "toggle"}
