from datetime import date, datetime
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import OpportunityCategory, OpportunityStatus


def _validate_http_url(val: str | None) -> str | None:
    if val is None:
        return None
    cleaned = val.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL must use http:// or https:// scheme")
    return cleaned


class OpportunityCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    organization: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=20000)
    category: OpportunityCategory
    domain: str | None = Field(default=None, max_length=100)
    location: str | None = Field(default=None, max_length=120)
    deadline: date | None = None
    event_date: date | None = None
    skills: list[str] = Field(default_factory=list)
    is_paid: bool | None = None
    experience: str | None = Field(default=None, max_length=100)
    eligibility: str | None = None
    prize: str | None = None
    team_size: str | None = Field(default=None, max_length=50)
    mode: str | None = Field(default=None, max_length=50)
    source: str = Field(min_length=1, max_length=100)
    source_url: str | None = Field(default=None, max_length=500)
    application_url: str = Field(min_length=1, max_length=500)
    posted_at: datetime | None = None
    status: OpportunityStatus = OpportunityStatus.active

    @field_validator("source_url", "application_url")
    @classmethod
    def check_urls(cls, v: str | None, info) -> str | None:
        url = _validate_http_url(v)
        if info.field_name == "application_url" and not url:
            raise ValueError("An application URL is required")
        return url


class OpportunityUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    organization: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=20000)
    category: OpportunityCategory | None = None
    domain: str | None = Field(default=None, max_length=100)
    location: str | None = Field(default=None, max_length=120)
    deadline: date | None = None
    event_date: date | None = None
    skills: list[str] | None = None
    is_paid: bool | None = None
    experience: str | None = Field(default=None, max_length=100)
    eligibility: str | None = None
    prize: str | None = None
    team_size: str | None = Field(default=None, max_length=50)
    mode: str | None = Field(default=None, max_length=50)
    source: str | None = Field(default=None, min_length=1, max_length=100)
    source_url: str | None = Field(default=None, max_length=500)
    application_url: str | None = Field(default=None, max_length=500)
    posted_at: datetime | None = None
    status: OpportunityStatus | None = None

    @field_validator("source_url", "application_url")
    @classmethod
    def check_urls(cls, v: str | None, info) -> str | None:
        url = _validate_http_url(v)
        if info.field_name == "application_url" and not url:
            raise ValueError("An application URL is required")
        return url

    @field_validator("title", "organization", "category", "skills", "source", "application_url", "status")
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError("This field cannot be cleared")
        return value


class OpportunityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    organization: str
    description: str | None
    category: OpportunityCategory
    domain: str | None
    location: str | None
    deadline: date | None
    event_date: date | None
    skills: list[str]
    is_paid: bool | None
    experience: str | None
    eligibility: str | None
    prize: str | None
    team_size: str | None
    mode: str | None
    source: str
    source_url: str | None
    application_url: str | None
    posted_at: datetime | None
    status: OpportunityStatus
    created_at: datetime
    updated_at: datetime


class OpportunityList(BaseModel):
    items: list[OpportunityRead]
    total: int
    page: int
    page_size: int
