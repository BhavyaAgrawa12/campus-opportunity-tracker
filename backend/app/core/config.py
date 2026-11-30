import os

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Campus Opportunity Tracker"
    API_PREFIX: str = "/api"
    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "change-me-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    DATABASE_URL: str = "sqlite:///./cot.db"
    REDIS_URL: str = "redis://localhost:6379/0"
    FERNET_KEY: str = ""
    MAILBOX_ENABLED: bool = False
    RESTRICT_FEED_WRITES: bool = True
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://campus-opportunity-tracker-r27w6089e.vercel.app",
        "https://campus-opportunity-tracker.vercel.app",
    ]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="after")
    def validate_production_secret(self) -> "Settings":
        is_prod = (
            self.ENVIRONMENT.lower() == "production"
            or os.getenv("RENDER", "").lower() == "true"
        )
        if is_prod and (
            not self.SECRET_KEY
            or self.SECRET_KEY == "change-me-in-production"
            or len(self.SECRET_KEY) < 32
        ):
            raise ValueError(
                "SECRET_KEY must be explicitly set to a strong secret (>= 32 chars) in production."
            )
        return self


settings = Settings()