"""
app/schemas/college.py — College Request & Response Schemas
=========================================================
Separates:
  - `CollegeRegisterRequest`: Input needed to create a College account (includes password).
  - `CollegePublicOut`: Safe public info returned to signup forms (no admin email exposed).
  - `CollegeOut`: Full profile returned to the authenticated College Admin.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class CollegeRegisterRequest(BaseModel):
    """Payload for self-registering a new College institution."""

    name: str = Field(..., min_length=2, max_length=255, description="Full official college name")
    code: str = Field(..., min_length=2, max_length=20, description="Short unique code e.g. DTU, RAIT")
    email: EmailStr = Field(..., description="College admin login email")
    password: str = Field(..., min_length=8, max_length=128, description="Password (min 8 chars)")
    location: str = Field(..., min_length=2, max_length=255, description="City, State e.g. Mumbai, Maharashtra")
    description: str | None = Field(default=None, description="Optional overview of the college")

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        """Always store college codes trimmed and UPPERCASE."""
        return value.strip().upper()

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("name", "location")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class CollegePublicOut(BaseModel):
    """
    Minimal public college info used by registration dropdowns/search.
    Intentionally omits `email` and internal timestamps.
    """

    id: int
    name: str
    code: str
    location: str

    model_config = ConfigDict(from_attributes=True)


class CollegeOut(BaseModel):
    """Full College profile returned after registration or `/college/me`."""

    id: int
    name: str
    code: str
    email: str
    location: str
    description: str | None
    is_active: bool
    created_at: datetime

    # Tells Pydantic v2 it can read attributes directly from a SQLAlchemy ORM object
    model_config = ConfigDict(from_attributes=True)
