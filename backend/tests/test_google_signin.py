from unittest.mock import Mock
from urllib.parse import parse_qs, urlsplit

from app.api.routes import google_auth
from app.core.config import settings


def test_callback_requires_matching_browser_state(client):
    response = client.get("/api/auth/google/callback?code=unused&state=wrong", follow_redirects=False)
    assert response.headers["location"] == "/?signin=retry"
    assert "cot_session" not in response.cookies


def test_google_signup_and_returning_login(client, monkeypatch):
    monkeypatch.setattr(settings, "GMAIL_CLIENT_ID", "test-client")
    monkeypatch.setattr(settings, "GMAIL_CLIENT_SECRET", "test-secret")
    token, profile = Mock(), Mock()
    token.json.return_value = {"access_token": "google-test-token"}
    profile.json.return_value = {"sub": "subject-123", "email": "student@gmail.com",
                                 "email_verified": True, "name": "Student"}
    post = Mock(return_value=token)
    monkeypatch.setattr(google_auth.httpx, "post", post)
    monkeypatch.setattr(google_auth.httpx, "get", Mock(return_value=profile))
    ids = []
    for _ in range(2):
        start = client.get("/api/auth/google/start", follow_redirects=False)
        params = parse_qs(urlsplit(start.headers["location"]).query)
        assert params["scope"] == ["openid email profile"]
        result = client.get("/api/auth/google/callback", params={"code":"test-code", "state":params["state"][0]}, follow_redirects=False)
        assert result.headers["location"] == "/"
        assert google_auth.challenge(post.call_args.kwargs["data"]["code_verifier"]) == params["code_challenge"][0]
        me = client.get("/api/auth/me").json()
        assert me["role"] == "student"
        ids.append(me["id"])
        client.cookies.clear()
    assert ids[0] == ids[1]
