from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Campus Opportunity Tracker"
    API_PREFIX: str = "/api"
    SECRET_KEY: str = "change-me-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    DATABASE_URL: str = "sqlite:///./cot.db"
    REDIS_URL: str = "redis://localhost:6379/0"
    FERNET_KEY: str = ""
    MAILBOX_ENABLED: bool = True
    RESTRICT_FEED_WRITES: bool = False
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://campus-opportunity-tracker-r27w6089e.vercel.app",
        "https://campus-opportunity-tracker.vercel.app",
    ]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()