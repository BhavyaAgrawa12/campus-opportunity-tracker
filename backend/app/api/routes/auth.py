from datetime import datetime, timedelta, timezone
from typing import Literal
from pydantic import BaseModel, EmailStr, Field
import base64
from email.message import EmailMessage
from email.utils import formataddr, parseaddr
import httpx
from app.models.email_proof import EmailProof
from html import escape
from app.core.request_peer import request_peer as _extract_client_ip
import hashlib
import os
import secrets

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import case, delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from app.api.deps import (
    CSRF_COOKIE_NAME,
    CurrentUser,
    DbDep,
    SESSION_COOKIE_NAME,
    TokenDep,
    extract_session_token,
)
from app.core.config import settings
from app.core.security import (
    create_access_token,
    decode_token_payload,
    hash_password,
    verify_password,
)
from app.models.enums import UserRole
from app.models.rate_limit import AuthRateLimit
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.schemas.auth import Token, UserCreate, UserLogin, UserRead, UserUpdate

router = APIRouter()

_DUMMY_HASH = hash_password(secrets.token_urlsafe(32))
_AUTH_WINDOW_SECONDS = 60
_AUTH_MAX_ATTEMPTS = 25


def _is_secure_cookie_request(request: Request) -> bool:
    forwarded_proto = request.headers.get("x-forwarded-proto", "").lower()
    return (
        request.url.scheme == "https"
        or forwarded_proto == "https"
        or settings.ENVIRONMENT.lower() == "production"
        or os.getenv("RENDER", "").lower() == "true"
    )


def _set_auth_cookies(
    response: Response, request: Request, access_token: str, csrf_token: str
) -> None:
    is_secure = _is_secure_cookie_request(request)
    # First-party Lax works via same-origin Vercel /api proxy even with 3rd-party cookies blocked
    samesite = "lax"
    max_age = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=is_secure,
        samesite=samesite,
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=True,
        secure=is_secure,
        samesite=samesite,
        max_age=max_age,
        path="/",
    )
    response.headers["X-CSRF-Token"] = csrf_token


def _clear_auth_cookies(response: Response, request: Request) -> None:
    is_secure = _is_secure_cookie_request(request)
    for name in (SESSION_COOKIE_NAME, CSRF_COOKIE_NAME):
        response.delete_cookie(
            key=name,
            path="/",
            secure=is_secure,
            samesite="lax",
        )


def _auth_attempt(request, db, email, operation):
    if os.getenv("RENDER", "").lower() == "true":
        # On the hosted path multiple users can share a Vercel egress address.
        # Separate account budgets while retaining a larger peer-wide spray limit.
        peer = _extract_client_ip(request)
        _check_auth_rate_limit(request, db, "edge:" + peer, attempts=300)
        _check_auth_rate_limit(request, db, operation + ":" + email)
    else:
        _check_auth_rate_limit(request, db)
        if operation == "login":
            _check_auth_rate_limit(request, db, email)


def _delivery_address(email):
    local, domain = email.lower().rsplit("@", 1)
    if domain in {"gmail.com", "googlemail.com"}:
        return local.split("+", 1)[0].replace(".", "") + "@gmail.com"
    return email.lower()


def _check_auth_rate_limit(request: Request, db: DbDep, account: str | None = None, *,
                           attempts: int = _AUTH_MAX_ATTEMPTS, window: int = _AUTH_WINDOW_SECONDS) -> None:
    client_host = _extract_client_ip(request)

    now = datetime.now(timezone.utc)
    key = ("account:" + hashlib.sha256(account.lower().encode()).hexdigest()) if account else f"auth:{client_host[:100]}"
    deadline = now + timedelta(seconds=window)
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    expired = AuthRateLimit.window_expires_at <= now
    # Atomic upsert keeps parallel attempts in the same window and counter.
    stmt = insert(AuthRateLimit).values(key=key, count=1, window_expires_at=deadline)
    stmt = stmt.on_conflict_do_update(
        index_elements=[AuthRateLimit.key],
        set_={
            "count": case((expired, 1), else_=AuthRateLimit.count + 1),
            "window_expires_at": case((expired, deadline), else_=AuthRateLimit.window_expires_at),
        },
        where=expired | (AuthRateLimit.count < attempts),
    ).returning(AuthRateLimit.count)
    db.execute(delete(AuthRateLimit).where(AuthRateLimit.window_expires_at <= now))
    accepted = db.scalar(stmt)
    if accepted is None:
        expires_at = db.scalar(select(AuthRateLimit.window_expires_at).where(AuthRateLimit.key == key))
        db.rollback()
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        retry_after = max(1, int((expires_at - now).total_seconds()))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )
    db.commit()


class CodeRequest(BaseModel):
    email: EmailStr
    purpose: Literal["register", "reset"]


class PasswordReset(BaseModel):
    email: EmailStr
    verification_code: str = Field(max_length=64)
    password: str = Field(min_length=8, max_length=72)


def send_code(email: str, purpose: str, code: str):
    if not settings.GMAIL_REFRESH_TOKEN and not (settings.RESEND_API_KEY and settings.EMAIL_FROM):
        raise HTTPException(503, "Account email delivery is unavailable")
    sender_name = "Campus Opportunity"
    registration = purpose == "register"
    heading = "Verify your email" if registration else "Reset your password"
    action = "finish creating your account" if registration else "reset your password"
    subject = f"{heading} for Campus Opportunity Tracker"
    instruction = f"Enter this code in Campus Opportunity Tracker to {action}."
    expiry = "This code expires in 10 minutes and can be used once."
    footer = "If you didn’t request this code, you can ignore this email."
    text = f"{heading}\n\n{instruction}\n\n{code}\n\n{expiry} Keep it private.\n\n{footer}"
    html = f"""<div style="background:#f4f6fa;padding:24px 12px;font:16px Arial,sans-serif;color:#202938">
      <div style="max-width:460px;margin:auto;padding:24px;background:#ffffff;border:1px solid #d8dee8;border-radius:12px">
        <p style="margin:0;color:#775009;font-size:14px;font-weight:bold">Campus Opportunity Tracker</p>
        <h1 style="margin:20px 0 12px;font-size:24px">{heading}</h1>
        <p style="line-height:1.5">{instruction}</p>
        <p style="background:#fff5db;padding:16px 4px;text-align:center;font:bold 20px monospace;letter-spacing:1px">{escape(code)}</p>
        <p style="font-size:14px;line-height:1.5">{expiry} Keep it private.</p>
        <p style="border-top:1px solid #d8dee8;padding-top:16px;color:#536075;font-size:13px">{footer}</p>
      </div></div>"""
    try:
        if settings.RESEND_API_KEY and settings.EMAIL_FROM:
            result = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                json={"from": formataddr((sender_name, parseaddr(settings.EMAIL_FROM)[1])), "to": [email],
                      "subject": subject, "text": text, "html": html},
                timeout=10,
            )
            # Resend's test sender only delivers to its owner. Other failures
            # (especially timeouts) must not trigger a second copy of the OTP.
            restricted = (result.status_code == 403 and
                          "only send testing emails" in result.text.lower())
            if not restricted or not settings.GMAIL_REFRESH_TOKEN:
                result.raise_for_status()
                return
        if settings.GMAIL_REFRESH_TOKEN:
            token = httpx.post("https://oauth2.googleapis.com/token", data={
                "client_id": settings.GMAIL_CLIENT_ID, "client_secret": settings.GMAIL_CLIENT_SECRET,
                "refresh_token": settings.GMAIL_REFRESH_TOKEN, "grant_type": "refresh_token",
            }, timeout=10)
            token.raise_for_status()
            message = EmailMessage()
            message["From"] = formataddr((sender_name, settings.GMAIL_SENDER_ADDRESS))
            message["To"] = email
            message["Subject"] = subject
            message.set_content(text)
            message.add_alternative(html, subtype="html")
            raw = base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")
            sent = httpx.post("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                              headers={"Authorization": "Bearer " + token.json()["access_token"]},
                              json={"raw": raw}, timeout=10)
            sent.raise_for_status()
            return
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Account email delivery is unavailable") from exc


@router.post("/email-code", status_code=202)
def request_code(payload: CodeRequest, request: Request, db: DbDep):
    email = payload.email.lower()
    address = _delivery_address(email)
    _auth_attempt(request, db, address, "request-code")
    _check_auth_rate_limit(request, db, "resend:" + address + ":" + payload.purpose, attempts=1, window=90)
    _check_auth_rate_limit(request, db, "email-code:" + address, attempts=3, window=900)
    _check_auth_rate_limit(request, db, "delivery-hour", attempts=30, window=3600)
    _check_auth_rate_limit(request, db, "delivery-day", attempts=150, window=86400)
    code = secrets.token_hex(8)
    now = datetime.now(timezone.utc)
    db.execute(delete(EmailProof).where(EmailProof.expires_at <= now))
    db.add(EmailProof(digest=hashlib.sha256(code.encode()).hexdigest(), email=email,
                      purpose=payload.purpose, expires_at=now + timedelta(minutes=10)))
    db.commit()
    try:
        send_code(email, payload.purpose, code)
    except HTTPException:
        db.execute(delete(EmailProof).where(EmailProof.digest == hashlib.sha256(code.encode()).hexdigest()))
        db.commit()
        raise
    return {"message": "Check your inbox for your verification code."}


def consume_code(db, email, purpose, code):
    digest = hashlib.sha256((code or "").strip().encode()).hexdigest()
    result = db.execute(delete(EmailProof).where(
        EmailProof.digest == digest, EmailProof.email == email.lower(),
        EmailProof.purpose == purpose, EmailProof.expires_at > datetime.now(timezone.utc)))
    if result.rowcount != 1:
        raise HTTPException(400, "A valid email verification code is required")


class PasswordChange(BaseModel):
    current_password: str = Field(max_length=72)
    new_password: str = Field(min_length=8, max_length=72)


@router.post("/change-password", status_code=204)
def change_password(payload: PasswordChange, request: Request, response: Response,
                    current_user: CurrentUser, db: DbDep):
    _check_auth_rate_limit(request, db, "change:" + str(current_user.id))
    user = db.scalar(select(User).where(User.id == current_user.id).with_for_update()
                     .execution_options(populate_existing=True))
    if len(payload.current_password.encode()) > 72 or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(403, "Current password is incorrect")
    if len(payload.new_password.encode()) > 72:
        raise HTTPException(422, "Password must be at most 72 bytes")
    user.password_hash = hash_password(payload.new_password)
    db.execute(delete(EmailProof).where(EmailProof.email == user.email, EmailProof.purpose == "reset"))
    db.commit()
    _clear_auth_cookies(response, request)


@router.post("/reset-password", status_code=204)
def reset_password(payload: PasswordReset, request: Request, db: DbDep):
    _auth_attempt(request, db, payload.email, "reset_password")
    if len(payload.password.encode()) > 72:
        raise HTTPException(422, "Password must be at most 72 bytes")
    user = db.scalar(select(User).where(User.email == payload.email.lower()).with_for_update())
    consume_code(db, payload.email, "reset", payload.verification_code)
    if user:
        user.password_hash = hash_password(payload.password)
    db.execute(delete(EmailProof).where(EmailProof.email == payload.email.lower(), EmailProof.purpose == "reset"))
    db.commit()


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserCreate, request: Request, response: Response, db: DbDep
) -> Token:
    _auth_attempt(request, db, payload.email, "register")
    if len(payload.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at most 72 bytes.",
        )
    if settings.require_email_proof:
        consume_code(db, payload.email, "register", payload.verification_code)
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Email already registered"
        )
    user = User(
        name=payload.name,
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        # Always enforce lowest-privilege role on self-registration (prevents privilege escalation)
        role=UserRole.student,
        domain=payload.domain,
        skills=payload.skills or [],
        location=payload.location,
        education=payload.education,
        preferred_role=payload.preferred_role,
        remote_preference=payload.remote_preference,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    access_token = create_access_token(subject=str(user.id), password_hash=user.password_hash)
    csrf_token = secrets.token_urlsafe(32)
    _set_auth_cookies(response, request, access_token, csrf_token)
    return Token(csrf_token=csrf_token)


@router.post("/login", response_model=Token)
def login(
    payload: UserLogin, request: Request, response: Response, db: DbDep
) -> Token:
    _auth_attempt(request, db, payload.email, "login")
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    valid = len(payload.password.encode("utf-8")) <= 72 and verify_password(
        payload.password, user.password_hash if user else _DUMMY_HASH
    )
    if not valid or user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = create_access_token(subject=str(user.id), password_hash=user.password_hash)
    csrf_token = secrets.token_urlsafe(32)
    _set_auth_cookies(response, request, access_token, csrf_token)
    return Token(csrf_token=csrf_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    db: DbDep,
    current_user: CurrentUser,
    bearer_token: TokenDep,
) -> None:
    token, _ = extract_session_token(request, bearer_token)
    if token:
        payload = decode_token_payload(token)
        jti = payload.get("jti") if payload else None
        exp = payload.get("exp") if payload else None
        if jti:
            now = datetime.now(timezone.utc)
            db.execute(delete(RevokedToken).where(RevokedToken.expires_at <= now))
            expires_at = (
                datetime.fromtimestamp(exp, tz=timezone.utc)
                if isinstance(exp, (int, float))
                else now
            )
            db.merge(RevokedToken(jti=str(jti), expires_at=expires_at))
            db.commit()
    _clear_auth_cookies(response, request)


@router.get("/me", response_model=UserRead)
def me(request: Request, response: Response, current_user: CurrentUser) -> User:
    csrf_token = request.cookies.get(CSRF_COOKIE_NAME)
    if not csrf_token:
        csrf_token = secrets.token_urlsafe(32)
        is_secure = _is_secure_cookie_request(request)
        response.set_cookie(
            key=CSRF_COOKIE_NAME,
            value=csrf_token,
            httponly=True,
            secure=is_secure,
            samesite="lax",
            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            path="/",
        )
    response.headers["X-CSRF-Token"] = csrf_token
    return current_user


@router.patch("/me", response_model=UserRead)
def update_profile(
    payload: UserUpdate, current_user: CurrentUser, db: DbDep
) -> User:
    update_data = payload.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(current_user, field, val)
    db.commit()
    db.refresh(current_user)
    return current_user