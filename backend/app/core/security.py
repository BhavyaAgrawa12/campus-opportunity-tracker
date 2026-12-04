from datetime import datetime, timedelta, timezone
from typing import Any
import uuid
import hmac

import bcrypt
import jwt

from app.core.config import settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(subject: str, expires_minutes: int | None = None, password_hash: str = "") -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload = {"sub": subject, "exp": expire, "jti": str(uuid.uuid4())}
    payload["credential"] = credential_stamp(password_hash)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def credential_stamp(password_hash: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), password_hash.encode(), "sha256").hexdigest()


def decode_token_payload(token: str) -> dict[str, Any] | None:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM], options={"require": ["exp", "sub", "jti"]})
    except jwt.PyJWTError:
        return None


def decode_token(token: str) -> str | None:
    payload = decode_token_payload(token)
    return payload.get("sub") if payload else None