from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, field_validator, ConfigDict, EmailStr, Field

from app.models.enums import UserRole


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    verification_code: str | None = Field(default=None, max_length=64)
    password: str = Field(min_length=12, max_length=72)
    role: UserRole = UserRole.student
    domain: str | None = Field(default=None, max_length=100)
    skills: list[Annotated[str, Field(max_length=80)]] = Field(default_factory=list, max_length=32)
    location: str | None = Field(default=None, max_length=120)
    education: str | None = Field(default=None, max_length=200)
    preferred_role: str | None = Field(default=None, max_length=120)
    remote_preference: bool | None = None


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    domain: str | None = Field(default=None, max_length=100)
    skills: list[Annotated[str, Field(max_length=80)]] | None = Field(default=None, max_length=32)
    location: str | None = Field(default=None, max_length=120)
    education: str | None = Field(default=None, max_length=200)
    preferred_role: str | None = Field(default=None, max_length=120)
    remote_preference: bool | None = None

    @field_validator("name", "skills")
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError("This field cannot be cleared")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    email: EmailStr
    role: UserRole
    domain: str | None
    skills: list[str]
    location: str | None
    education: str | None
    preferred_role: str | None
    remote_preference: bool | None
    is_active: bool
    created_at: datetime


class Token(BaseModel):
    csrf_token: str | None = None