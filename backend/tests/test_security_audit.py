from __future__ import annotations

from uuid import uuid4


def _register_user(client, **extra):
    email = f"sec.{uuid4().hex[:8]}@poornima.edu.in"
    payload = {
        "name": "Security Tester",
        "email": email,
        "password": "StrongPassword123!",
        **extra,
    }
    resp = client.post("/api/auth/register", json=payload)
    return resp, email


def test_self_register_cannot_escalate_to_admin(client):
    resp, _ = _register_user(client, role="admin")
    assert resp.status_code == 201
    token = resp.cookies["cot_session"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "student"

    # Attempting admin action must return 403 Forbidden
    client.get("/api/scrapers")
    toggle_resp = client.patch("/api/scrapers/unstop/toggle", headers=headers)
    assert toggle_resp.status_code == 403


def test_overlong_password_rejected_cleanly(client):
    resp, _ = _register_user(client, password="A" * 100)
    assert resp.status_code == 422


def test_email_allowlist_requires_auth_and_prevents_idor(client):
    # Unauthenticated read/write must be rejected
    assert client.get("/api/email/allowlist").status_code == 401
    assert (
        client.post(
            "/api/email/allowlist",
            json={"email_account_id": str(uuid4()), "sender_email": "tpo@poornima.edu.in"},
        ).status_code
        == 401
    )

    # User A creates an email account
    r1, _ = _register_user(client)
    h1 = {"Authorization": f"Bearer {r1.cookies['cot_session']}"}
    acc_resp = client.post(
        "/api/email/accounts",
        headers=h1,
        json={
            "email": "usera@poornima.edu.in",
            "provider": "gmail",
            "imap_server": "8.8.8.8",
            "imap_port": 993,
            "username": "usera@poornima.edu.in",
            "password": "app-password-16chars",
            "mailbox_folder": "Nomination",
        },
    )
    assert acc_resp.status_code == 201
    acc_id = acc_resp.json()["id"]

    # User B must NOT be able to add allowlist entries to User A's mailbox
    r2, _ = _register_user(client)
    h2 = {"Authorization": f"Bearer {r2.cookies['cot_session']}"}
    idor_resp = client.post(
        "/api/email/allowlist",
        headers=h2,
        json={"email_account_id": acc_id, "sender_email": "spoof@evil.example"},
    )
    assert idor_resp.status_code == 403

    # Malformed UUID should return 400, not 500
    assert client.delete("/api/email/accounts/not-a-uuid", headers=h1).status_code == 400


def test_imap_ssrf_targets_blocked(client):
    r, _ = _register_user(client)
    headers = {"Authorization": f"Bearer {r.cookies['cot_session']}"}

    for bad_host, bad_port in [
        ("127.0.0.1", 993),
        ("localhost", 993),
        ("169.254.169.254", 993),
        ("10.0.0.1", 993),
        ("imap.gmail.com", 143),
    ]:
        resp = client.post(
            "/api/email/accounts",
            headers=headers,
            json={
                "email": "user@poornima.edu.in",
                "provider": "gmail",
                "imap_server": bad_host,
                "imap_port": bad_port,
                "username": "user@poornima.edu.in",
                "password": "app-password-16chars",
                "mailbox_folder": "Nomination",
            },
        )
        assert resp.status_code == 422, f"Expected 422 for {(bad_host, bad_port)}, got {resp.status_code}"


def test_xss_javascript_url_rejected_on_opportunity(client):
    r, _ = _register_user(client)
    headers = {"Authorization": f"Bearer {r.cookies['cot_session']}"}

    for bad_url in ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>"]:
        resp = client.post(
            "/api/opportunities",
            headers=headers,
            json={
                "title": "XSS Probe",
                "organization": "TestCorp",
                "category": "job",
                "source": "manual",
                "application_url": bad_url,
            },
        )
        assert resp.status_code == 422


def test_security_headers_present(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert "Content-Security-Policy" in resp.headers


def test_scraper_logs_and_refresh_require_admin_and_cooldown(client, monkeypatch):
    from unittest.mock import AsyncMock
    from sqlalchemy import select
    from app.api.routes import scrapers as scrapers_route
    from app.core.database import get_db
    from app.core.scheduler import scraper_scheduler
    from app.main import app
    from app.models.enums import UserRole
    from app.models.user import User

    # Public aggregate status and source list remain accessible
    assert client.get("/api/scrapers/status").status_code == 200
    assert client.get("/api/scrapers").status_code == 200

    # Unauthenticated rejected on logs and refresh
    assert client.get("/api/scrapers/logs").status_code == 401
    assert client.post("/api/scrapers/refresh").status_code == 401

    # Student rejected (403)
    r_student, student_email = _register_user(client)
    student_headers = {"Authorization": f"Bearer {r_student.cookies['cot_session']}"}
    assert client.get("/api/scrapers/logs", headers=student_headers).status_code == 403
    assert client.post("/api/scrapers/refresh", headers=student_headers).status_code == 403

    # Promote a second user to admin
    r_admin, admin_email = _register_user(client)
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        admin_user = db.scalar(select(User).where(User.email == admin_email))
        admin_user.role = UserRole.admin
        db.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass

    admin_headers = {"Authorization": f"Bearer {r_admin.cookies['cot_session']}"}
    assert client.get("/api/scrapers/logs", headers=admin_headers).status_code == 200

    # Reset cooldown & mock execute_scrape
    monkeypatch.setattr(scrapers_route, "_last_manual_refresh_at", None)
    monkeypatch.setattr(scraper_scheduler, "execute_scrape", AsyncMock(return_value=[]))

    first = client.post("/api/scrapers/refresh", headers=admin_headers)
    assert first.status_code == 200

    # Immediate repeat hits cooldown (429)
    second = client.post("/api/scrapers/refresh", headers=admin_headers)
    assert second.status_code == 429
    assert "Retry-After" in second.headers


def test_httponly_cookie_csrf_and_server_logout(client):
    reg_resp, _ = _register_user(client)
    assert reg_resp.status_code == 201
    assert "cot_session" in reg_resp.cookies
    assert "cot_csrf" in reg_resp.cookies
    csrf_token = reg_resp.json()["csrf_token"]
    assert csrf_token

    # Cookie-based GET works without Bearer header
    me_resp = client.get("/api/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.headers.get("X-CSRF-Token")

    # Cookie-based PATCH without X-CSRF-Token fails with 403
    bad_patch = client.patch("/api/auth/me", json={"location": "Jaipur"})
    assert bad_patch.status_code == 403

    # Cookie-based PATCH with valid X-CSRF-Token succeeds
    ok_patch = client.patch(
        "/api/auth/me",
        json={"location": "Jaipur"},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert ok_patch.status_code == 200
    assert ok_patch.json()["location"] == "Jaipur"

    # Server-side logout revokes token and clears cookies
    old_bearer = reg_resp.cookies["cot_session"]
    logout_resp = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf_token})
    assert logout_resp.status_code == 204

    # Subsequent request using either cookie or old Bearer token is rejected
    assert client.get("/api/auth/me").status_code == 401
    assert (
        client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_bearer}"}).status_code
        == 401
    )


def test_production_settings_require_strong_secret_and_restrictive_defaults(monkeypatch):
    import pytest as _pytest
    from pydantic import ValidationError
    from app.core.config import Settings

    monkeypatch.delenv("MAILBOX_ENABLED", raising=False)
    monkeypatch.delenv("RESTRICT_FEED_WRITES", raising=False)
    monkeypatch.delenv("ENVIRONMENT", raising=False)

    # Default dev settings are restrictive on mailbox and shared feed writes
    dev_settings = Settings(_env_file=None)
    assert dev_settings.MAILBOX_ENABLED is False
    assert dev_settings.RESTRICT_FEED_WRITES is True

    # Production with default or short secret must fail validation
    with _pytest.raises(ValidationError):
        Settings(_env_file=None, ENVIRONMENT="production")
    with _pytest.raises(ValidationError):
        Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY="too-short")

    # Production with strong >=32 char secret succeeds
    prod_settings = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="a" * 32,
    )
    assert prod_settings.ENVIRONMENT == "production"


def test_db_auth_rate_limiter_and_revoked_token_pruning(client):
    from datetime import datetime, timedelta, timezone
    from app.core.database import get_db
    from app.main import app
    from app.models.rate_limit import AuthRateLimit
    from app.models.revoked_token import RevokedToken

    # Simulate 25 failed login attempts from the same client
    ip_headers = {"X-Forwarded-For": "203.0.113.42"}
    for attempt in range(25):
        r = client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "wrongpassword"},
            headers={"X-Forwarded-For": str(attempt) if attempt else "testclient"},
        )
        assert r.status_code == 401

    # 26th attempt hits DB-backed 429 rate limit
    blocked = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "wrongpassword"},
        headers=ip_headers,
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers

    # Expire the rate-limit window in DB and insert an expired RevokedToken
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        entry = db.get(AuthRateLimit, "auth:testclient")
        assert entry is not None
        for entry in db.query(AuthRateLimit).all():
            entry.window_expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        db.add(
            RevokedToken(
                jti="expired-jti-123",
                expires_at=datetime.now(timezone.utc) - timedelta(minutes=10),
            )
        )
        db.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass

    # After window expiry, request is allowed again (returns 401, not 429)
    allowed = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "wrongpassword"},
        headers=ip_headers,
    )
    assert allowed.status_code == 401

    # Register & logout prunes expired RevokedToken rows
    reg, _ = _register_user(client)
    csrf = reg.json()["csrf_token"]
    assert client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf}).status_code == 204

    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        assert db.get(RevokedToken, "expired-jti-123") is None
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass
