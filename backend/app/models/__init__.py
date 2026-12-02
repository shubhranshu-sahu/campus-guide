"""
app/models/__init__.py — Central Model Registry
================================================
Importing all models here ensures:
  1. Any file can import cleanly: `from app.models import College, Student`
  2. Importing `app.models` registers every table on `Base.metadata` so
     SQLAlchemy always knows about all relationships.
"""

from app.models.base import Base, TimestampMixin
from app.models.college import College
from app.models.coordinator import Coordinator
from app.models.data_entry import DataEntry
from app.models.enums import ApprovalStatus, EntryCategory
from app.models.student import Student

__all__ = [
    "Base",
    "TimestampMixin",
    "ApprovalStatus",
    "EntryCategory",
    "College",
    "Coordinator",
    "Student",
    "DataEntry",
]
