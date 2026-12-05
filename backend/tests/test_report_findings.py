from contextlib import contextmanager
from time import perf_counter
from unittest.mock import Mock

from test_saved_applications import _register

import jwt
import pytest
from sqlalchemy import insert

from app.api.deps import get_db
from app.core.config import settings, Settings
from app.core.security import decode_token_payload
from app.main import app, public_read_allowed
from app.models.opportunity import Opportunity
from app.services import email_service as mail


def test_email_proof_and_recovery(client, monkeypatch):
    codes = {}
    from app.api.routes import auth
    monkeypatch.setattr(settings, "RESEND_API_KEY", "test-only")
    monkeypatch.setattr(auth, "send_code", lambda email, purpose, code: codes.update({purpose: code}))
    email = "owner@example.org"
    form = {"email": email, "name": "Student", "password": "test-password-1"}
    assert client.post("/api/auth/register", json=form).status_code == 400
    for purpose in ("register", "reset"):
        assert client.post("/api/auth/email-code", json={"email": email, "purpose": purpose}).status_code == 202
    session = client.post("/api/auth/register", json={**form, "verification_code": codes["register"]})
    assert session.status_code == 201
    assert "access_token" not in session.json()
    old = session.cookies["cot_session"]
    reset = {"email": email, "password": "changed-password", "verification_code": codes["reset"]}
    assert client.post("/api/auth/reset-password", json=reset).status_code == 204
    assert client.post("/api/auth/reset-password", json=reset).status_code == 400
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer " + old}).status_code == 401
    assert client.post("/api/auth/login", json=reset).status_code == 200


@pytest.mark.parametrize("missing", ["sub", "exp", "jti"])
def test_required_claims(missing):
    payload = {"sub": "test", "jti": "id", "exp": 4102444800}
    del payload[missing]
    assert decode_token_payload(jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")) is None


def test_staging_rejects_example_secret():
    with pytest.raises(ValueError):
        Settings(ENVIRONMENT="staging", SECRET_KEY="replace-with-a-secure-random-secret-key")


def test_feed_bounds(client):
    _register(client)
    for params in [[("skills", "x")] * 500, {"location": "x"*10000}, {"domain": "y"*10000}]:
        assert client.get("/api/opportunities", params=params).status_code == 422


def test_aggregate_metrics_and_literal_search(client):
    _register(client)
    with contextmanager(app.dependency_overrides[get_db])() as db:
        row = {"title": "Engineer", "organization": "Test", "category": "job", "source": "test", "application_url": "https://example.org"}
        for _ in range(50):
            db.execute(insert(Opportunity), [row]*1000)
        db.commit()
    start = perf_counter()
    data = client.get("/api/opportunities/metrics").json()
    elapsed = perf_counter() - start
    assert data["total"] == data["by_category"]["job"]["live"] == 50000
    print(f"SQLite 50k metrics: {elapsed:.3f}s")
    assert elapsed < 1
    assert client.get("/api/opportunities", params={"q": "%%%%"}).json()["total"] == 0


def test_imap_dns_fails_closed(monkeypatch):
    monkeypatch.setattr(mail.socket, "getaddrinfo", Mock(side_effect=mail.socket.gaierror()))
    with pytest.raises(ValueError):
        mail.validate_imap_target("mail.example.org", 993)


def test_imap_pins_numeric_destination_and_checks_hostname(monkeypatch):
    target = Mock(host="mail.example.org", port=993)
    monkeypatch.setattr(mail.socket, "getaddrinfo", Mock(return_value=[(2,1,6,"",("8.8.8.8",993))]))
    connect = Mock()
    monkeypatch.setattr(mail.socket, "create_connection", connect)
    mail.VerifiedIMAP._create_socket(target, 15)
    connect.assert_called_once_with(("8.8.8.8",993), 15)
    target.ssl_context.wrap_socket.assert_called_once_with(connect.return_value, server_hostname="mail.example.org")


def test_read_budget_resets():
    assert all(public_read_allowed("test-peer", 60) for _ in range(240))
    assert not public_read_allowed("test-peer", 60)
    assert public_read_allowed("test-peer", 120)


def test_duplicate_keeps_curated_listing(client):
    from datetime import date
    from sqlalchemy import select
    from pipeline.runner import ingest_drafts
    from scrapers.base import OpportunityDraft
    from app.models.enums import OpportunityCategory, OpportunityStatus
    with contextmanager(app.dependency_overrides[get_db])() as db:
        row = Opportunity(title="Developer", organization="Campus", category=OpportunityCategory.job,
                          description="Curated", source="manual", application_url="https://example.org/job",
                          status=OpportunityStatus.expired)
        db.add(row)
        db.commit()
        draft = OpportunityDraft(title=row.title, organization=row.organization, source="feed",
                                 category=row.category, application_url="https://example.org/other",
                                 description="Changed", deadline=date(2040, 1, 1))
        assert ingest_drafts([draft], db) == (0, 1, 0)
        db.commit()
        db.refresh(row)
        assert (row.description, row.deadline, row.status) == ("Curated", None, OpportunityStatus.expired)


def test_system_mailbox_private(client):
    from test_saved_applications import _register, _headers
    from app.models.email import EmailAccount
    with contextmanager(app.dependency_overrides[get_db])() as db:
        row = EmailAccount(email="system@example.org", username="system", password_encrypted="fixture")
        db.add(row)
        db.commit()
        account_id = row.id
    headers = _headers(_register(client))
    assert client.get("/api/email/accounts", headers=headers).json() == []
    assert client.post(f"/api/email/accounts/{account_id}/sync", headers=headers).status_code == 403


def test_payload_limits(client):
    from test_saved_applications import _register, _headers
    headers = _headers(_register(client, role="admin"))
    assert client.post("/api/email/ingest-raw", headers=headers, json={"raw_content": "x"*10000000}).status_code == 413
    assert client.patch("/api/auth/me", headers=headers, json={"skills": ["x"]*10000}).status_code == 422


def test_production_headers_and_origins(client, monkeypatch):
    import app.main as main
    monkeypatch.setattr(main, "production", True)
    assert "max-age=" in client.get("/api/health").headers["Strict-Transport-Security"]
    for origin in ("https://random.example", "https://campus-opportunity-tracker-r27w6089e.vercel.app"):
        r = client.options("/api/health", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})
        assert "Access-Control-Allow-Origin" not in r.headers


@pytest.mark.parametrize("address", ["127.0.0.1", "::1", "169.254.169.254"])
def test_imap_refuses_internal_resolution(monkeypatch, address):
    monkeypatch.setattr(mail.socket, "getaddrinfo", lambda *a, **kw: [(2,1,6,"",(address,993))])
    with pytest.raises(ValueError):
        mail.validate_imap_target("mail.example.org", 993)


def test_password_change_invalidates_session(client):
    from test_saved_applications import _register, _headers
    token = _register(client)
    headers = _headers(token)
    payload = {"current_password": "secure-test-secret123!", "new_password": "updated-long-password"}
    assert client.post("/api/auth/change-password", json=payload, headers=headers).status_code == 204
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_folder_and_sender_constraints():
    from app.api.routes.email import EmailAccountCreate, SenderAllowlistCreate
    with pytest.raises(ValueError):
        EmailAccountCreate(email="test@example.org", username="test", password="dummy",
                           mailbox_folder='unmatched"')
    with pytest.raises(ValueError):
        SenderAllowlistCreate(email_account_id="fixture", sender_email="two addresses")


def test_enrollment_unknown_and_existing_match_before_proof(client, monkeypatch):
    from test_saved_applications import _register
    _register(client, email="known@example.org")
    monkeypatch.setattr(settings, "RESEND_API_KEY", "test-only")
    def register(email):
        return client.post("/api/auth/register", json={"email":email, "password":"secure-password", "name":"test"})
    known, unknown = register("known@example.org"), register("other@example.org")
    assert known.status_code == unknown.status_code == 400
    assert known.json() == unknown.json()


def test_login_hash_check_for_known_and_unknown_accounts(client, monkeypatch):
    from app.api.routes import auth
    from test_saved_applications import _register
    _register(client, email="known@example.org")
    check = Mock(wraps=auth.verify_password)
    monkeypatch.setattr(auth, "verify_password", check)
    for email in ("known@example.org", "unknown@example.org"):
        response = client.post("/api/auth/login", json={"email": email, "password": "incorrect"})
        assert response.status_code == 401
    assert check.call_count == 2


@pytest.mark.parametrize(("purpose", "heading"), [("register", "Verify your email"), ("reset", "Reset your password")])
def test_verification_delivery_uses_backend_key(monkeypatch, purpose, heading):
    from app.api.routes import auth
    monkeypatch.setattr(settings, "RESEND_API_KEY", "test-only")
    monkeypatch.setattr(settings, "EMAIL_FROM", "campus@example.org")
    post = Mock()
    monkeypatch.setattr(auth.httpx, "post", post)
    auth.send_code("user@example.org", purpose, "fixture-code")
    args, kwargs = post.call_args
    assert args == ("https://api.resend.com/emails",)
    assert kwargs["headers"]["Authorization"] == "Bearer test-only"
    assert kwargs["json"]["to"] == ["user@example.org"]
    assert kwargs["json"]["from"] == "Campus Opportunity <campus@example.org>"
    assert heading in kwargs["json"]["subject"]
    for version in ("html", "text"):
        body = kwargs["json"][version]
        assert body.count("fixture-code") == 1
        assert heading in body and "10 minutes" in body
    assert "test-only" not in str(kwargs["json"])


def test_source_catalog_is_read_only_and_filters_legacy_addresses(client):
    from sqlalchemy import delete, select
    from app.models.source import Source
    from app.models.enums import SourceType
    with contextmanager(app.dependency_overrides[get_db])() as db:
        db.execute(delete(Source))
        db.add(Source(name="email_student@example.org", type=SourceType.email))
        db.commit()
    response = client.get("/api/scrapers")
    assert response.json() == []
    with contextmanager(app.dependency_overrides[get_db])() as db:
        assert len(db.scalars(select(Source)).all()) == 1


def test_gmail_sends_multipart_code(monkeypatch):
    import base64
    from email import message_from_bytes
    from app.api.routes import auth
    monkeypatch.setattr(settings, "GMAIL_REFRESH_TOKEN", "fixture")
    token = Mock()
    token.json.return_value = {"access_token": "fixture-access"}
    monkeypatch.setattr(settings, "RESEND_API_KEY", "test")
    monkeypatch.setattr(settings, "EMAIL_FROM", "onboarding@resend.dev")
    denied = Mock(status_code=403, text="You can only send testing emails to your own email address")
    post = Mock(side_effect=[denied, token, Mock()])
    monkeypatch.setattr(auth.httpx, "post", post)
    auth.send_code("student@example.org", "register", "sample-code")
    sent = post.call_args
    message = message_from_bytes(base64.urlsafe_b64decode(sent.kwargs["json"]["raw"]))
    assert message["From"] == f"Campus Opportunity <{settings.GMAIL_SENDER_ADDRESS}>"
    assert message["To"] == "student@example.org"
    assert [part.get_content_type() for part in message.get_payload()] == ["text/plain", "text/html"]
    assert sent.kwargs["headers"]["Authorization"] == "Bearer fixture-access"

def test_render_peer_uses_last_ingress_hop(monkeypatch):
    from fastapi import Request
    from app.core.request_peer import request_peer
    monkeypatch.setenv("RENDER", "true")
    def peer(header):
        request = Request({"type": "http", "client": ("10.0.0.1", 80),
                           "headers": [(b"x-forwarded-for", header)]})
        return request_peer(request)
    assert peer(b"192.0.2.10, 203.0.113.6") == "203.0.113.6"
    assert peer(b"invalid") == "10.0.0.1"


def test_shared_egress_keeps_separate_account_budgets(client, monkeypatch):
    from contextlib import contextmanager
    from fastapi import Request, HTTPException
    from app.api.routes.auth import _auth_attempt
    from app.api.deps import get_db
    from app.main import app
    monkeypatch.setenv("RENDER", "true")
    request = Request({"type":"http", "client":("10.0.0.1", 80), "headers":[]})
    with contextmanager(app.dependency_overrides[get_db])() as db:
        for _ in range(25):
            _auth_attempt(request, db, "a@example.org", "login")
        with pytest.raises(HTTPException) as error:
            _auth_attempt(request, db, "a@example.org", "login")
        assert error.value.status_code == 429
        _auth_attempt(request, db, "b@example.org", "login")


def test_code_cooldown_applies_across_gmail_aliases(client, monkeypatch):
    from app.api.routes import auth
    sender = Mock()
    monkeypatch.setattr(auth, "send_code", sender)
    path = "/api/auth/email-code"
    def issue(email):
        return client.post(path, json={"email":email, "purpose":"register"})
    assert issue("sample.owner@gmail.com").status_code == 202
    limited = issue("sampleowner+demo@gmail.com")
    assert limited.status_code == 429
    assert 0 < int(limited.headers["Retry-After"]) <= 90
    assert sender.call_count == 1


@pytest.mark.parametrize(("label","maximum"), [("delivery-hour",30),("delivery-day",150)])
def test_exhausted_sender_budget_prevents_provider_call(client, monkeypatch, label, maximum):
    import hashlib
    from datetime import datetime, timedelta, timezone
    from app.api.routes import auth
    from app.models.rate_limit import AuthRateLimit
    sender = Mock()
    monkeypatch.setattr(auth, "send_code", sender)
    with contextmanager(app.dependency_overrides[get_db])() as db:
        db.add(AuthRateLimit(key="account:" + hashlib.sha256(label.encode()).hexdigest(),
                             count=maximum, window_expires_at=datetime.now(timezone.utc)+timedelta(minutes=5)))
        db.commit()
    result = client.post("/api/auth/email-code", json={"email":"budget@example.org", "purpose":"register"})
    assert result.status_code == 429
    sender.assert_not_called()

def test_eight_digit_password_signup_and_login(client):
    payload = {"name":"Student", "email":"digits@example.org", "password":"40836195"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/login", json=payload).status_code == 200
