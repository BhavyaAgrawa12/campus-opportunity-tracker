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
    token = resp.json()["access_token"]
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
    h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    acc_resp = client.post(
        "/api/email/accounts",
        headers=h1,
        json={
            "email": "usera@poornima.edu.in",
            "provider": "gmail",
            "imap_server": "imap.gmail.com",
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
    h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}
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
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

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
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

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
