"""
app/models/coordinator.py — Coordinator ORM Model (`coordinators` table)
=========================================================================
WHAT THIS REPRESENTS:
    A Faculty/Campus Coordinator who registers under a college `code`, starts
    with `status = 'pending'`, and—once `'approved'` by the college admin—can:
      1. Approve or reject `students` in their college.
      2. Create, update, and delete `data_entries` (campus notices/events).
"""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Enum as SAEnum, ForeignKey, Index, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import ApprovalStatus, enum_values

if TYPE_CHECKING:
    from app.models.college import College
    from app.models.data_entry import DataEntry
    from app.models.student import Student


class Coordinator(Base, TimestampMixin):
    """ORM model mapped to the MySQL `coordinators` table."""

    __tablename__ = "coordinators"

    # ── Primary Key ──────────────────────────────────────────────────────────
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # ── Identity & Login ─────────────────────────────────────────────────────
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        comment="Globally unique login email",
    )
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)

    # ── Tenant Link (Foreign Key -> colleges.id) ─────────────────────────────
    # If the parent College is deleted, MySQL deletes its coordinators too.
    college_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("colleges.id", ondelete="CASCADE"),
        nullable=False,
        comment="College tenant this coordinator belongs to",
    )

    # ── Approval Workflow ────────────────────────────────────────────────────
    status: Mapped[ApprovalStatus] = mapped_column(
        SAEnum(ApprovalStatus, values_callable=enum_values, name="coordinator_status"),
        default=ApprovalStatus.PENDING,
        server_default=text("'pending'"),
        nullable=False,
        comment="Only 'approved' coordinators can log in and manage campus data",
    )
    approved_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        comment="Timestamp when college admin approved this coordinator",
    )
    rejection_reason: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
        comment="Optional explanation when college rejects or revokes access",
    )

    # ── Relationships ────────────────────────────────────────────────────────
    # Single-row parent (`college`) uses selectin so auth guards can check
    # `coordinator.college.is_active` safely in async. Collections use `raise`
    # so we never accidentally load hundreds of students/entries on login.
    college: Mapped[College] = relationship(
        "College",
        back_populates="coordinators",
        lazy="selectin",
    )
    admitted_students: Mapped[list[Student]] = relationship(
        "Student",
        back_populates="admitted_by",
        lazy="raise",
    )
    data_entries: Mapped[list[DataEntry]] = relationship(
        "DataEntry",
        back_populates="coordinator",
        lazy="raise",
    )

    # ── Composite Index ──────────────────────────────────────────────────────
    # Speeds up the College Dashboard query:
    #   SELECT * FROM coordinators WHERE college_id = ? AND status = 'pending'
    __table_args__ = (
        Index("idx_coordinators_college_status", "college_id", "status"),
    )

    def __repr__(self) -> str:
        return (
            f"<Coordinator id={self.id} email={self.email!r} "
            f"college_id={self.college_id} status={self.status.value!r}>"
        )
