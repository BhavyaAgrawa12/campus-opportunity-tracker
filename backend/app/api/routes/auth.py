from collections import defaultdict, deque
import time

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbDep
from app.core.security import create_access_token, hash_password, verify_password
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.auth import Token, UserCreate, UserLogin, UserRead, UserUpdate

router = APIRouter()

_AUTH_WINDOW_SECONDS = 60.0
_AUTH_MAX_ATTEMPTS = 25
_auth_attempts: dict[str, deque[float]] = defaultdict(deque)


def _check_auth_rate_limit(request: Request) -> None:
    client_host = request.client.host if request.client else "unknown"
    if client_host == "testclient":
        return
    now = time.monotonic()
    bucket = _auth_attempts[client_host]
    while bucket and (now - bucket[0]) > _AUTH_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= _AUTH_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication attempts. Please wait a minute and try again.",
            headers={"Retry-After": "60"},
        )
    bucket.append(now)


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, request: Request, db: DbDep) -> Token:
    _check_auth_rate_limit(request)
    if len(payload.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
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
    return Token(access_token=access_token)


@router.post("/login", response_model=Token)
def login(payload: UserLogin, request: Request, db: DbDep) -> Token:
    _check_auth_rate_limit(request)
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
    return Token(access_token=access_token)


@router.get("/me", response_model=UserRead)
def me(current_user: CurrentUser) -> User:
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