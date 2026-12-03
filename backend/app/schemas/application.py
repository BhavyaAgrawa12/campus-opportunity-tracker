from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, field_validator, ConfigDict, Field

from app.models.enums import ApplicationStatus, OpportunityCategory


from app.schemas.opportunity import OpportunityRead


class ApplicationCreate(BaseModel):
    opportunity_id: UUID
    status: ApplicationStatus = ApplicationStatus.applied
    notes: str | None = Field(default=None, max_length=5000)


class ApplicationUpdate(BaseModel):
    status: ApplicationStatus | None = None
    notes: str | None = Field(default=None, max_length=5000)

    @field_validator("status")
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError("This field cannot be cleared")
        return value


class ApplicationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    opportunity_id: UUID
    status: ApplicationStatus
    applied_at: datetime | None
    notes: str | None
    created_at: datetime
    updated_at: datetime
    opportunity: OpportunityRead


class ManualApplicationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1, max_length=255)
    organization: str = Field(min_length=1, max_length=255)
    category: OpportunityCategory
    status: ApplicationStatus = ApplicationStatus.applied
    notes: str | None = Field(default=None, max_length=5000)


class ManualApplicationRead(ManualApplicationCreate):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
