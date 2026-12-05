import secrets
import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import credential_stamp, decode_token_payload
from app.models.enums import UserRole
from app.models.revoked_token import RevokedToken
from app.models.user import User

SESSION_COOKIE_NAME = "cot_session"
CSRF_COOKIE_NAME = "cot_csrf"
_MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

DbDep = Annotated[Session, Depends(get_db)]
TokenDep = Annotated[str | None, Depends(oauth2_scheme)]


def extract_session_token(request: Request, bearer_token: str | None) -> tuple[str | None, bool]:
    """Return (token, used_cookie). Bearer header takes precedence over cookie."""
    if bearer_token:
        return bearer_token, False
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token, True
    return None, False


def get_current_user(request: Request, db: DbDep, bearer_token: TokenDep) -> User:
    token, used_cookie = extract_session_token(request, bearer_token)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if used_cookie and request.method.upper() in _MUTATING_METHODS:
        cookie_csrf = request.cookies.get(CSRF_COOKIE_NAME)
        header_csrf = request.headers.get("X-CSRF-Token")
        if (
            not cookie_csrf
            or not header_csrf
            or not secrets.compare_digest(cookie_csrf, header_csrf)
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid or missing CSRF token",
            )

    payload = decode_token_payload(token)
    subject = payload.get("sub") if payload else None
    if subject is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    jti = payload.get("jti") if payload else None
    if jti and db.get(RevokedToken, str(jti)) is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = uuid.UUID(subject)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    user = db.get(User, user_id)
    if user is None or not user.is_active or not secrets.compare_digest(str(payload.get("credential", "")), credential_stamp(user.password_hash)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_current_admin(current_user: CurrentUser) -> User:
    if current_user.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user


CurrentAdmin = Annotated[User, Depends(get_current_admin)]
def get_optional_user(request: Request, db: DbDep, bearer_token: TokenDep) -> User | None:
    try:
        return get_current_user(request, db, bearer_token)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return None


OptionalUser = Annotated[User | None, Depends(get_optional_user)]


def can_view_college_mail(user: User | None) -> bool:
    return bool(user and user.role == UserRole.student
                and user.email.rsplit("@", 1)[-1].lower() == "poornima.edu.in")
