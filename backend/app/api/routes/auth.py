from datetime import datetime, timedelta, timezone
import os
import secrets

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import delete, select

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


def _extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop
    return request.client.host if request.client else "unknown"


def _check_auth_rate_limit(request: Request, db: DbDep) -> None:
    client_host = _extract_client_ip(request)
    if client_host == "testclient":
        return

    now = datetime.now(timezone.utc)
    # Opportunistically prune expired rate-limit entries
    db.execute(delete(AuthRateLimit).where(AuthRateLimit.window_expires_at <= now))

    key = f"auth:{client_host[:100]}"
    entry = db.get(AuthRateLimit, key)
    if entry is None:
        db.add(
            AuthRateLimit(
                key=key,
                count=1,
                window_expires_at=now + timedelta(seconds=_AUTH_WINDOW_SECONDS),
            )
        )
        db.commit()
        return

    expires_at = entry.window_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        entry.count = 1
        entry.window_expires_at = now + timedelta(seconds=_AUTH_WINDOW_SECONDS)
        db.commit()
        return

    if entry.count >= _AUTH_MAX_ATTEMPTS:
        retry_after = max(1, int((expires_at - now).total_seconds()))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please wait a minute and try again.",
            headers={"Retry-After": str(retry_after)},
        )

    entry.count += 1
    db.commit()


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserCreate, request: Request, response: Response, db: DbDep
) -> Token:
    _check_auth_rate_limit(request, db)
    if len(payload.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at most 72 bytes.",
        )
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
    access_token = create_access_token(subject=str(user.id))
    csrf_token = secrets.token_urlsafe(32)
    _set_auth_cookies(response, request, access_token, csrf_token)
    return Token(access_token=access_token, csrf_token=csrf_token)


@router.post("/login", response_model=Token)
def login(
    payload: UserLogin, request: Request, response: Response, db: DbDep
) -> Token:
    _check_auth_rate_limit(request, db)
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if (
        user is None
        or len(payload.password.encode("utf-8")) > 72
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = create_access_token(subject=str(user.id))
    csrf_token = secrets.token_urlsafe(32)
    _set_auth_cookies(response, request, access_token, csrf_token)
    return Token(access_token=access_token, csrf_token=csrf_token)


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