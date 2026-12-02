"""
app/models/enums.py — Shared Python Enums Mapped to MySQL ENUM Columns
=======================================================================
WHY THIS FILE EXISTS:
    Defining enums in one shared module prevents circular imports when multiple
    models (e.g. `Coordinator` and `Student`) use the same enum.

IMPORTANT SQLALCHEMY + MYSQL DETAIL:
    In MySQL, our tables define lowercase values:
        ENUM('pending', 'approved', 'rejected')
        ENUM('event', 'notice', 'announcement', 'general')

    By default, SQLAlchemy sends Python enum *NAMES* (`"PENDING"`), NOT *VALUES*
    (`"pending"`). Always use `enum_values(...)` inside `SAEnum(...)` so
    SQLAlchemy reads and writes the lowercase values defined in MySQL.
"""

import enum


class ApprovalStatus(enum.Enum):
    """
    Approval lifecycle shared by `coordinators` and `students`.

    State flow:
        PENDING ──▶ APPROVED  (access granted)
                └──▶ REJECTED  (access denied / revoked; can be re-approved later)
    """
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class EntryCategory(enum.Enum):
    """
    Category tag for campus knowledge entries in `data_entries`.
    Used by both UI filters and Part 2 AI metadata filtering.
    """
    EVENT = "event"
    NOTICE = "notice"
    ANNOUNCEMENT = "announcement"
    GENERAL = "general"


def enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    """
    Helper for SQLAlchemy's `SAEnum(..., values_callable=enum_values)`.
    Returns `['pending', 'approved', 'rejected']` instead of `['PENDING', ...]`.
    """
    return [member.value for member in enum_cls]
