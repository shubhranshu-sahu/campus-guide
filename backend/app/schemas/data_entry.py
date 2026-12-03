"""
app/schemas/data_entry.py — Knowledge Base DataEntry Schemas (Step 5)
======================================================================
Defines Pydantic v2 validation for creating, updating, and returning campus
knowledge entries (`notices`, `events`, `announcements`, `general`).

ACCOUNTABILITY & RAG METADATA:
    `DataEntryOut` exposes both `created_by` (FK ID) and `author_name` /
    `author_email` so the frontend UI and future Part 2 RAG vector payloads
    always carry clear attribution of who published each notice.
"""

from datetime import datetime, timezone

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import EntryCategory


def _clean_tags(raw_tags: list[str] | None) -> list[str] | None:
    """Trims, lowercases, and deduplicates keyword tags while preserving order."""
    if raw_tags is None:
        return None
    seen: set[str] = set()
    cleaned: list[str] = []
    for tag in raw_tags:
        normalized = tag.strip().lower()
        if normalized and normalized not in seen:
            seen.add(normalized)
            cleaned.append(normalized)
    return cleaned


def _to_naive_utc(dt: datetime | None) -> datetime | None:
    """Converts timezone-aware datetimes (e.g. JS `.toISOString()`) to naive UTC for MySQL DATETIME."""
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


class DataEntryCreate(BaseModel):
    """Payload sent by a Coordinator to publish a new campus knowledge entry."""

    title: str = Field(..., min_length=3, max_length=255, description="Entry headline")
    content: str = Field(..., min_length=5, description="Full notice/event text for students and RAG")
    category: EntryCategory = Field(default=EntryCategory.GENERAL, description="event | notice | announcement | general")
    tags: list[str] | None = Field(default=None, description="Optional keyword tags e.g. ['exam', 'cse']")
    expiry_date: datetime | None = Field(default=None, description="Optional expiration date/time")
    attachment_url: str | None = Field(default=None, max_length=500, description="Optional external PDF/form link")

    @field_validator("title", "content")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("attachment_url")
    @classmethod
    def clean_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if not cleaned.startswith(("http://", "https://")):
            raise ValueError("Attachment URL must start with http:// or https://")
        return cleaned

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, value: list[str] | None) -> list[str] | None:
        return _clean_tags(value)

    @field_validator("expiry_date")
    @classmethod
    def normalize_expiry(cls, value: datetime | None) -> datetime | None:
        return _to_naive_utc(value)


class DataEntryUpdate(BaseModel):
    """Partial update payload (only the author Coordinator can update an entry)."""

    title: str | None = Field(default=None, min_length=3, max_length=255)
    content: str | None = Field(default=None, min_length=5)
    category: EntryCategory | None = None
    tags: list[str] | None = None
    expiry_date: datetime | None = None
    attachment_url: str | None = Field(default=None, max_length=500)

    @field_validator("title", "content")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("attachment_url")
    @classmethod
    def clean_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if not cleaned.startswith(("http://", "https://")):
            raise ValueError("Attachment URL must start with http:// or https://")
        return cleaned

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, value: list[str] | None) -> list[str] | None:
        return _clean_tags(value)

    @field_validator("expiry_date")
    @classmethod
    def normalize_expiry(cls, value: datetime | None) -> datetime | None:
        return _to_naive_utc(value)


class DataEntryOut(BaseModel):
    """Response schema returning entry data along with author accountability fields."""

    id: int
    title: str
    content: str
    category: EntryCategory
    tags: list[str] | None
    expiry_date: datetime | None
    attachment_url: str | None
    college_id: int
    created_by: int | None
    author_name: str | None = None
    author_email: str | None = None
    is_vectorized: bool
    vector_point_id: str | None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
