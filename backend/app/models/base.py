"""
app/models/base.py — SQLAlchemy Declarative Base & Timestamp Mixin
==================================================================
WHY THIS FILE EXISTS:
    1. `Base`: Every ORM class inherits from `Base` so SQLAlchemy knows how
       to map Python classes to MySQL tables. Keeping `Base` in its own tiny
       file prevents circular imports between `database.py` and `models/*.py`.
    2. `TimestampMixin`: Instead of copy-pasting `created_at` and `updated_at`
       into every single model file, any model can inherit `(Base, TimestampMixin)`
       to get both columns automatically.
"""

from datetime import datetime

from sqlalchemy import DateTime, func, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    """
    Base class for all SQLAlchemy ORM models.
    SQLAlchemy stores table definitions in `Base.metadata`.
    """
    pass


class TimestampMixin:
    """
    Reusable mixin that adds `created_at` and `updated_at` DATETIME columns.

    Usage:
        class College(Base, TimestampMixin):
            ...

    How timestamps stay accurate automatically:
        - `server_default=text("CURRENT_TIMESTAMP")`: MySQL sets `created_at`
          on INSERT even if Python doesn't pass a value.
        - `onupdate=func.current_timestamp()`: Whenever SQLAlchemy executes an
          UPDATE on a row, it refreshes `updated_at` (and MySQL's own
          `ON UPDATE CURRENT_TIMESTAMP` acts as a second safety net).
    """

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=text("CURRENT_TIMESTAMP"),
        onupdate=func.current_timestamp(),
        nullable=False,
    )
