"""
app/models/data_entry.py — DataEntry ORM Model (`data_entries` table)
======================================================================
WHAT THIS REPRESENTS:
    The structured MySQL "source of truth" for all campus knowledge:
    notices, events, announcements, and general policies.

HOW PART 1 & PART 2 CONNECT HERE:
    - In Part 1 (now): Coordinators create, view, edit, and delete entries in MySQL.
      `is_vectorized` stays False and `vector_point_id` stays NULL.
    - In Part 2 (later): Whenever an entry is created or updated, `ai-service/`
      chunks `title + content`, generates embeddings, stores them in Qdrant with
      `college_id` metadata, and sets `is_vectorized = True` + `vector_point_id`.
"""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import EntryCategory, enum_values

if TYPE_CHECKING:
    from app.models.college import College
    from app.models.coordinator import Coordinator


class DataEntry(Base, TimestampMixin):
    """ORM model mapped to the MySQL `data_entries` table."""

    __tablename__ = "data_entries"

    # ── Primary Key ──────────────────────────────────────────────────────────
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # ── Campus Knowledge Content ─────────────────────────────────────────────
    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Headline shown in UI and prepended to AI vector chunks",
    )
    content: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="Full text body that will be embedded for RAG search in Part 2",
    )
    category: Mapped[EntryCategory] = mapped_column(
        SAEnum(EntryCategory, values_callable=enum_values, name="entry_category"),
        default=EntryCategory.GENERAL,
        server_default=text("'general'"),
        nullable=False,
        comment="event | notice | announcement | general",
    )
    tags: Mapped[list[str] | None] = mapped_column(
        JSON,
        nullable=True,
        comment="Optional keyword list e.g. ['exams', 'cse', 'deadline']",
    )
    expiry_date: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        comment="Optional expiration so AI can filter out outdated notices",
    )
    attachment_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
        comment="Optional PDF/form URL included as a source link in AI answers",
    )

    # ── Ownership & Multi-Tenant Isolation ───────────────────────────────────
    college_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("colleges.id", ondelete="CASCADE"),
        nullable=False,
        comment="Isolates knowledge strictly to one college",
    )
    # Uses ON DELETE SET NULL so official campus notices survive if the
    # coordinator who posted them leaves or is removed later.
    created_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("coordinators.id", ondelete="SET NULL"),
        nullable=True,
        comment="Author coordinator ID (NULL if that coordinator was deleted)",
    )

    # ── Vector DB Sync Tracking (Used in Part 2) ─────────────────────────────
    is_vectorized: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("0"),
        nullable=False,
        comment="False until embedded and synced to the Vector DB",
    )
    vector_point_id: Mapped[str | None] = mapped_column(
        String(100),
        unique=True,
        nullable=True,
        comment="Deterministic UUID in Qdrant/Vector DB for clean updates/deletes",
    )

    # ── Relationships ────────────────────────────────────────────────────────
    college: Mapped[College] = relationship(
        "College",
        back_populates="data_entries",
        lazy="raise",
    )
    coordinator: Mapped[Coordinator | None] = relationship(
        "Coordinator",
        back_populates="data_entries",
        lazy="raise",
    )

    # ── Indexes ──────────────────────────────────────────────────────────────
    # - idx_entries_college_category: Fast per-college + category filtering.
    # - idx_entries_vectorized: Lets background jobs quickly find `is_vectorized = 0`.
    __table_args__ = (
        Index("idx_entries_college_category", "college_id", "category"),
        Index("idx_entries_vectorized", "is_vectorized"),
    )

    def __repr__(self) -> str:
        return (
            f"<DataEntry id={self.id} title={self.title!r} "
            f"college_id={self.college_id} category={self.category.value!r}>"
        )
