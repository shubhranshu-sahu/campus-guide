"""
app/schemas/auth.py — Shared Authentication Schemas
===================================================
Pydantic models validate incoming JSON requests and shape outgoing JSON responses.
Unlike ORM models (which mirror MySQL), schemas NEVER expose `password_hash`.
"""

from pydantic import BaseModel, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    """JSON body expected when logging in as College, Coordinator, or Student."""

    email: EmailStr = Field(..., description="Registered email address")
    password: str = Field(..., min_length=6, description="Account password")

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        """Trim whitespace and lowercase email so logins are case-insensitive."""
        return str(value).strip().lower()


class TokenResponse(BaseModel):
    """
    JSON response returned after a successful login.
    Matches what `frontend/js/pages/auth.js` stores in `localStorage`.
    """

    access_token: str = Field(..., description="Signed Bearer JWT token")
    token_type: str = Field("bearer", description="Token scheme ('bearer')")
    entity_type: str = Field(..., description="Role: 'college' | 'coordinator' | 'student'")
    entity_id: int = Field(..., description="Primary key ID of the logged-in entity")
    college_id: int = Field(..., description="Tenant college ID")


class ApprovalActionRequest(BaseModel):
    """Optional request body sent when rejecting/revoking a coordinator or student."""

    rejection_reason: str | None = Field(
        default=None,
        max_length=500,
        description="Optional explanation shown or stored for the rejection",
    )
