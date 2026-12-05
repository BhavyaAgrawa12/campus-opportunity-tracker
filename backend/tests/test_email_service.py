from __future__ import annotations

from uuid import uuid4


def _register(client):
    email = f"stu.{uuid4().hex[:8]}@learn-poornima.in"
    resp = client.post(
        "/api/auth/register",
        json={
            "name": "Bhavya",
            "email": email,
            "password": "secure-test-secret123!",
            "role": "student",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.cookies["cot_session"]


def _headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_nomination_import_keeps_distinct_subjects_with_shared_url(client):
    from contextlib import contextmanager
    from sqlalchemy import select
    from app.api.deps import get_db
    from app.main import app
    from app.models.opportunity import Opportunity
    from app.services.email_service import ingest_raw_emails, sync_sample_placement_mailbox, hide_legacy_demo_listings

    subjects = ["Nomination Form - Bosch", "Nomination Form - BOT Consulting"]
    messages = [f"Subject: {subject}\n\nPlease see the placement instructions." for subject in subjects]
    with contextmanager(app.dependency_overrides[get_db])() as db:
        sync_sample_placement_mailbox(db)
        hide_legacy_demo_listings(db)
        assert not db.scalars(select(Opportunity).where(Opportunity.status != "removed")).all()
        first = ingest_raw_emails(messages, db, nominations=True)
        assert first["records_added"] == 2
        second = ingest_raw_emails(messages, db, nominations=True)
        assert second["duplicates"] == 2
        active = db.scalars(select(Opportunity).where(Opportunity.status == "active")).all()
        assert {item.title for item in active} == set(subjects)
        assert all(item.category.value == "nomination" for item in active)


def test_email_api_ingest_raw(client):
    # Unauthenticated rejected
    payload = {
        "subject": "Campus Hackathon 2026",
        "body": "Join the annual Poornima Hackathon. Last date to apply: 2026-11-10. Register at https://unstop.com/hackathons/poornima-2026. Skills: python, react",
        "sender": "TPO Cell",
    }
    assert client.post("/api/email/ingest-raw", json=payload).status_code == 401

    token = _register(client)
    headers = _headers(token)

    res = client.post("/api/email/ingest-raw", json=payload, headers=headers)
    assert res.status_code == 403
    from test_admin_scrapers import _register as register_admin
    res = client.post("/api/email/ingest-raw", json=payload, headers=_headers(register_admin(client, role="admin")))
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert data["draft"]["category"] == "hackathon"
    assert "https://unstop.com/hackathons/poornima-2026" in data["draft"]["application_url"]


def test_email_account_management(client):
    token = _register(client)
    headers = _headers(token)

    # Create email account
    payload = {
        "email": "student@example.org",
        "provider": "gmail",
        "imap_server": "8.8.8.8",
        "imap_port": 993,
        "username": "student@example.org",
        "password": "sample-secret-app-password",
        "mailbox_folder": "INBOX",
    }
    res = client.post("/api/email/accounts", json=payload, headers=headers)
    assert res.status_code == 201
    acc = res.json()
    assert acc["email"] == "student@example.org"
    account_id = acc["id"]

    # List email accounts
    list_res = client.get("/api/email/accounts", headers=headers)
    assert list_res.status_code == 200
    accounts = list_res.json()
    assert len(accounts) >= 1
    assert any(a["id"] == account_id for a in accounts)

    # Delete email account
    del_res = client.delete(f"/api/email/accounts/{account_id}", headers=headers)
    assert del_res.status_code == 204


def test_nomination_tag_filtering(client):
    from app.services.email_service import ingest_raw_emails, is_email_tagged_with
    from app.core.database import get_db
    from app.main import app

    nomination_email = """From: placement@poornima.edu.in
Subject: [Nomination] Smart Rajasthan Hackathon 2026
Date: Thu, 24 Sep 2026 10:00:00 +0530
Content-Type: text/plain; charset="utf-8"

Nominations are invited for Smart Rajasthan Hackathon.
Deadline: 28 October 2026.
Register: https://unstop.com/hackathons/smart-rajasthan
"""

    regular_newsletter = """From: news@generic.com
Subject: Weekly Newsletter - Tech Highlights
Date: Thu, 24 Sep 2026 10:00:00 +0530
Content-Type: text/plain; charset="utf-8"

Here are the top 10 articles from around the web this week.
"""

    # 1. Verify tag check
    assert is_email_tagged_with(nomination_email, "Nomination") is True
    assert is_email_tagged_with(regular_newsletter, "Nomination") is False

    # 2. Test ingest with tag_filter="Nomination"
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        res = ingest_raw_emails(
            raw_emails=[nomination_email, regular_newsletter],
            db=db,
            source_name="test_nomination_sync",
            tag_filter="Nomination",
        )
        # Only the nomination email should be parsed
        assert res["records_parsed"] == 1
        assert res["records_added"] == 1
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass
