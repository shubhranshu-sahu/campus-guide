"""
app/schemas/coordinator.py — Coordinator Request & Response Schemas
=================================================================
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import ApprovalStatus


class CoordinatorRegisterRequest(BaseModel):
    """Payload for a Coordinator signing up under an existing College code."""

    full_name: str = Field(..., min_length=2, max_length=255, description="Coordinator's full name")
    email: EmailStr = Field(..., description="Coordinator's login email")
    password: str = Field(..., min_length=8, max_length=128, description="Password (min 8 chars)")
    college_code: str = Field(..., min_length=2, max_length=20, description="Target college code e.g. RAIT")

    @field_validator("college_code")
    @classmethod
    def normalize_college_code(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("full_name")
    @classmethod
    def strip_full_name(cls, value: str) -> str:
        return value.strip()


class CoordinatorOut(BaseModel):
    """Safe Coordinator profile returned by auth and management endpoints."""

    id: int
    full_name: str
    email: str
    college_id: int
    status: ApprovalStatus
    approved_at: datetime | None
    rejection_reason: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
