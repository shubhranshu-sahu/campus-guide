"""
app/models/college.py — College ORM Model (`colleges` table)
=============================================================
WHAT THIS REPRESENTS:
    A College is the top-level tenant (institution) AND its admin account.
    Everything in Campus Guide belongs to a College:
        College ──approves──▶ Coordinators ──admit──▶ Students
                                           └─create─▶ DataEntries

WHY `lazy="raise"` ON COLLECTION RELATIONSHIPS?
    In sync SQLAlchemy, accessing `college.coordinators` triggers a hidden query
    automatically. In *async* SQLAlchemy, hidden lazy queries fail with
    `MissingGreenlet`, while `lazy="selectin"` on every collection would pull
    ALL students, coordinators, and notices into memory on EVERY login/auth check!
    Using `lazy="raise"` keeps single-row queries super fast and forces you to
    opt in explicitly with `selectinload(College.coordinators)` when you truly
    want the nested list.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

# Only imported during static type-checking (IDE autocomplete), NOT at runtime.
# This avoids circular import errors between College <-> Coordinator/Student/DataEntry.
if TYPE_CHECKING:
    from app.models.coordinator import Coordinator
    from app.models.data_entry import DataEntry
    from app.models.student import Student


class College(Base, TimestampMixin):
    """ORM model mapped to the MySQL `colleges` table."""

    __tablename__ = "colleges"

    # ── Primary Key ──────────────────────────────────────────────────────────
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # ── Identity & Login Credentials ─────────────────────────────────────────
    name: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        comment="Official institution name (must be unique)",
    )
    code: Mapped[str] = mapped_column(
        String(20),
        unique=True,
        nullable=False,
        comment="Short unique code (e.g. 'DTU', 'RAIT') selected during registration",
    )
    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        comment="College admin login email",
    )
    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="bcrypt hashed password — never expose in API responses",
    )

    # ── Institution Profile ──────────────────────────────────────────────────
    location: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Campus city/state (e.g. 'Mumbai, Maharashtra')",
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        comment="Optional institution overview",
    )

    # ── Status (Prepared for future super_admin control) ─────────────────────
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("1"),
        nullable=False,
        comment="Soft-disable flag; False suspends college without deleting data",
    )

    # ── Relationships (Load explicitly via selectinload() when needed) ───────
    coordinators: Mapped[list[Coordinator]] = relationship(
        "Coordinator",
        back_populates="college",
        lazy="raise",
        cascade="all, delete-orphan",
    )
    students: Mapped[list[Student]] = relationship(
        "Student",
        back_populates="college",
        lazy="raise",
        cascade="all, delete-orphan",
    )
    data_entries: Mapped[list[DataEntry]] = relationship(
        "DataEntry",
        back_populates="college",
        lazy="raise",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"<College id={self.id} code={self.code!r} name={self.name!r}>"
