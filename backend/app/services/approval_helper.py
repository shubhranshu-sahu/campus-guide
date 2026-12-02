"""
app/services/approval_helper.py — Shared Tenant-Scoped Member Approval Helpers
==============================================================================
WHY THIS FILE EXISTS:
    Both `college_service.py` (managing Coordinators) and `coordinator_service.py`
    (managing Students) share the exact same tenant-isolation and status workflow:
      1. List members belonging to `college_id` (optionally filtered by status).
      2. Fetch one member by ID and verify they belong to `college_id` (404 / 403).
      3. Transition status to APPROVED or REJECTED cleanly.

    Extracting this shared logic once prevents subtle bugs (like forgetting a
    `college_id` check in one place) and keeps both service files concise.
"""

from datetime import datetime, timezone
from typing import TypeVar

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.coordinator import Coordinator
from app.models.enums import ApprovalStatus
from app.models.student import Student

MemberT = TypeVar("MemberT", Coordinator, Student)


def utc_now_naive() -> datetime:
    """Returns current UTC time without tzinfo to match MySQL `DATETIME` columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def list_members_for_college(
    db: AsyncSession,
    model_cls: type[MemberT],
    college_id: int,
    status_filter: ApprovalStatus | None = None,
) -> list[MemberT]:
    """Lists Coordinators or Students for a single college, newest first."""
    stmt = select(model_cls).where(model_cls.college_id == college_id)

    if status_filter is not None:
        stmt = stmt.where(model_cls.status == status_filter)

    stmt = stmt.order_by(model_cls.created_at.desc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_owned_member(
    db: AsyncSession,
    model_cls: type[MemberT],
    member_id: int,
    college_id: int,
    role_label: str,
) -> MemberT:
    """
    Fetches a Coordinator or Student by ID and enforces strict tenant ownership:
      - Raises 404 if the ID does not exist.
      - Raises 403 if the record belongs to a different college.
    """
    result = await db.execute(select(model_cls).where(model_cls.id == member_id))
    member = result.scalar_one_or_none()

    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{role_label} with ID {member_id} not found.",
        )

    if member.college_id != college_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: You can only manage {role_label.lower()}s for your own college.",
        )

    return member
