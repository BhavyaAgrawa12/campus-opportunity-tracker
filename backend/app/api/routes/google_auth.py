"""Google sign-in via the authorization-code flow with PKCE."""
import base64
import hashlib
import secrets
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import ForeignKey, String, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import mapped_column

from app.api.deps import DbDep
from app.api.routes.auth import _is_secure_cookie_request, _set_auth_cookies
from app.core.config import settings
from app.core.database import Base
from app.core.security import create_access_token, hash_password
from app.models.user import User

router = APIRouter()
COOKIE = "campus_google_flow"
PATH = "/api/auth/google"


class GoogleIdentity(Base):
    __tablename__ = "google_identities"
    subject = mapped_column(String(255), primary_key=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)


def challenge(value):
    return base64.urlsafe_b64encode(hashlib.sha256(value.encode()).digest()).decode().rstrip("=")


def finish(success=False):
    response = RedirectResponse("/" if success else "/?signin=retry", status_code=303)
    response.delete_cookie(COOKIE, path=PATH)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@router.get("/start")
def start(request: Request):
    if not settings.GMAIL_CLIENT_ID or not settings.GMAIL_CLIENT_SECRET:
        return finish()
    verifier = secrets.token_urlsafe(48)
    state = secrets.token_urlsafe(32)
    params = urlencode(dict(client_id=settings.GMAIL_CLIENT_ID,
        redirect_uri=settings.GOOGLE_SIGNIN_REDIRECT_URI, response_type="code",
        scope="openid email profile", state=state, code_challenge=challenge(verifier),
        code_challenge_method="S256", prompt="select_account"))
    response = RedirectResponse("https://accounts.google.com/o/oauth2/v2/auth?" + params)
    response.set_cookie(COOKIE, state + "." + verifier, max_age=600, httponly=True,
                        secure=_is_secure_cookie_request(request), samesite="lax", path=PATH)
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/callback")
def callback(request: Request, db: DbDep, state: str = "", code: str = ""):
    expected, _, verifier = request.cookies.get(COOKIE, "").partition(".")
    if not code or not verifier or not secrets.compare_digest(expected.encode(), state.encode()):
        return finish()
    try:
        token = httpx.post("https://oauth2.googleapis.com/token", data={
            "client_id": settings.GMAIL_CLIENT_ID, "client_secret": settings.GMAIL_CLIENT_SECRET,
            "redirect_uri": settings.GOOGLE_SIGNIN_REDIRECT_URI, "code": code,
            "code_verifier": verifier, "grant_type": "authorization_code"}, timeout=10)
        token.raise_for_status()
        info = httpx.get("https://openidconnect.googleapis.com/v1/userinfo",
                         headers={"Authorization": "Bearer " + token.json()["access_token"]}, timeout=10)
        info.raise_for_status()
        profile = info.json()
        subject, email = profile["sub"], profile["email"].lower()
        if not subject or not email or profile.get("email_verified") is not True:
            return finish()
        identity = db.get(GoogleIdentity, subject)
        if identity:
            user = db.get(User, identity.user_id)
            if user.email != email:
                return finish()
        else:
            # Only Google-managed addresses establish ownership for first-time linking.
            if not (email.endswith("@gmail.com") or profile.get("hd")):
                return finish()
            user = db.scalar(select(User).where(User.email == email).with_for_update())
            if user is None:
                user = User(name=(profile.get("name") or email.split("@")[0])[:120],
                            email=email, password_hash=hash_password(secrets.token_urlsafe(32)))
                db.add(user)
                db.flush()
            db.add(GoogleIdentity(subject=subject, user_id=user.id))
        if not user.is_active:
            return finish()
        db.commit()
    except (httpx.HTTPError, KeyError, ValueError, IntegrityError):
        db.rollback()
        return finish()
    response = finish(True)
    _set_auth_cookies(response, request, create_access_token(subject=str(user.id),
                      password_hash=user.password_hash), secrets.token_urlsafe(32))
    return response
