import os
import secrets

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Campus Opportunity Tracker"
    API_PREFIX: str = "/api"
    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "change-me-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    DATABASE_URL: str = "sqlite:///./cot.db"
    GMAIL_SENDER_ADDRESS: str = "jarvis787834@gmail.com"
    GOOGLE_SIGNIN_REDIRECT_URI: str = "https://campus-opportunity-tracker.vercel.app/api/auth/google/callback"
    GMAIL_CLIENT_ID: str = ""
    GMAIL_CLIENT_SECRET: str = ""
    GMAIL_REFRESH_TOKEN: str = ""
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = ""

    @property
    def require_email_proof(self) -> bool:
        return bool(self.GMAIL_REFRESH_TOKEN or self.RESEND_API_KEY or self.ENVIRONMENT.lower() != "test" or os.getenv("RENDER", "").lower() == "true")

    REDIS_URL: str = "redis://localhost:6379/0"
    FERNET_KEY: str = ""
    MAILBOX_ENABLED: bool = False
    RESTRICT_FEED_WRITES: bool = True
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://campus-opportunity-tracker.vercel.app",
    ]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="after")
    def validate_production_secret(self) -> "Settings":
        is_prod = (
            self.ENVIRONMENT.lower() not in {"development", "test"}
            or os.getenv("RENDER", "").lower() == "true"
        )
        if is_prod and (
            not self.SECRET_KEY
            or self.SECRET_KEY in {"change-me-in-production", "replace-with-a-secure-random-secret-key"}
            or len(self.SECRET_KEY) < 32
        ):
            raise ValueError(
                "SECRET_KEY must be explicitly set to a strong secret (>= 32 chars) in production."
            )
        if not is_prod and self.SECRET_KEY == "change-me-in-production":
            self.SECRET_KEY = secrets.token_urlsafe(48)
        return self


settings = Settings()