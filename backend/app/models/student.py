"""
app/models/student.py — Student ORM Model (`students` table)
=============================================================
WHAT THIS REPRESENTS:
    A Student who registers under a college `code`, starts as `'pending'`,
    and—once `'approved'` by any approved coordinator of that college—can
    log in and query the campus AI assistant (Part 2).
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
    from app.models.coordinator import Coordinator


class Student(Base, TimestampMixin):
    """ORM model mapped to the MySQL `students` table."""

    __tablename__ = "students"

    # ── Primary Key ──────────────────────────────────────────────────────────
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # ── Identity & Login ─────────────────────────────────────────────────────
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        comment="Globally unique student login email",
    )
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)

    # ── Tenant Link (Foreign Key -> colleges.id) ─────────────────────────────
    college_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("colleges.id", ondelete="CASCADE"),
        nullable=False,
        comment="College tenant whose knowledge this student can query",
    )

    # ── Audit Link (Foreign Key -> coordinators.id) ──────────────────────────
    # Nullable while pending. Uses ON DELETE SET NULL so if a faculty member
    # leaves the college later, admitted students are NOT deleted.
    admitted_by_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("coordinators.id", ondelete="SET NULL"),
        nullable=True,
        comment="Coordinator who approved this student (NULL while pending)",
    )

    # ── Approval Workflow ────────────────────────────────────────────────────
    status: Mapped[ApprovalStatus] = mapped_column(
        SAEnum(ApprovalStatus, values_callable=enum_values, name="student_status"),
        default=ApprovalStatus.PENDING,
        server_default=text("'pending'"),
        nullable=False,
        comment="Only 'approved' students can log in and chat with the AI agent",
    )
    approved_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        comment="Timestamp of the latest approval action",
    )
    rejection_reason: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
        comment="Optional explanation when coordinator rejects or revokes access",
    )

    # ── Relationships ────────────────────────────────────────────────────────
    # Parent `college` uses selectin so auth guards can verify `is_active`.
    college: Mapped[College] = relationship(
        "College",
        back_populates="students",
        lazy="selectin",
    )
    admitted_by: Mapped[Coordinator | None] = relationship(
        "Coordinator",
        back_populates="admitted_students",
        foreign_keys=[admitted_by_id],
        lazy="raise",
    )

    # ── Composite Index ──────────────────────────────────────────────────────
    # Speeds up the Coordinator Dashboard query:
    #   SELECT * FROM students WHERE college_id = ? AND status = 'pending'
    __table_args__ = (
        Index("idx_students_college_status", "college_id", "status"),
    )

    def __repr__(self) -> str:
        return (
            f"<Student id={self.id} email={self.email!r} "
            f"college_id={self.college_id} status={self.status.value!r}>"
        )
