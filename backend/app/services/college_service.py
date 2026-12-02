"""
app/services/college_service.py — College Admin & Public Discovery Logic
========================================================================
Handles:
  - Public college listing/search for registration forms
  - Listing coordinators within the authenticated college
  - Approving and rejecting/revoking coordinator access
"""

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.college import College
from app.models.coordinator import Coordinator
from app.models.enums import ApprovalStatus
from app.services.approval_helper import (
    get_owned_member,
    list_members_for_college,
    utc_now_naive,
)


# ── Public Discovery (No Auth Required) ──────────────────────────────────────

async def get_public_college_codes(db: AsyncSession) -> list[College]:
    """Returns all active colleges sorted by code for signup dropdowns."""
    stmt = (
        select(College)
        .where(College.is_active.is_(True))
        .order_by(College.code.asc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def search_public_colleges(
    db: AsyncSession,
    query: str | None = None,
    limit: int = 20,
) -> list[College]:
    """Searches active colleges by name or code (case-insensitive)."""
    stmt = select(College).where(College.is_active.is_(True))

    if query and query.strip():
        pattern = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(College.name.ilike(pattern), College.code.ilike(pattern))
        )

    stmt = stmt.order_by(College.name.asc()).limit(limit)
    result = await db.execute(stmt)
    return list(result.scalars().all())


# ── Coordinator Management (College Admin Only) ──────────────────────────────

async def get_college_coordinators(
    db: AsyncSession,
    college_id: int,
    status_filter: ApprovalStatus | None = None,
) -> list[Coordinator]:
    """Lists all coordinators for `college_id`, optionally filtered by status."""
    return await list_members_for_college(
        db=db,
        model_cls=Coordinator,
        college_id=college_id,
        status_filter=status_filter,
    )


async def approve_coordinator(
    db: AsyncSession,
    college_id: int,
    coordinator_id: int,
) -> Coordinator:
    """Approves (or re-approves) a Coordinator belonging to `college_id`."""
    coordinator = await get_owned_member(
        db=db,
        model_cls=Coordinator,
        member_id=coordinator_id,
        college_id=college_id,
        role_label="Coordinator",
    )

    coordinator.status = ApprovalStatus.APPROVED
    coordinator.approved_at = utc_now_naive()
    coordinator.rejection_reason = None

    await db.flush()
    await db.refresh(coordinator)
    return coordinator


async def reject_coordinator(
    db: AsyncSession,
    college_id: int,
    coordinator_id: int,
    rejection_reason: str | None = None,
) -> Coordinator:
    """Rejects or revokes a Coordinator belonging to `college_id`."""
    coordinator = await get_owned_member(
        db=db,
        model_cls=Coordinator,
        member_id=coordinator_id,
        college_id=college_id,
        role_label="Coordinator",
    )

    coordinator.status = ApprovalStatus.REJECTED
    coordinator.rejection_reason = rejection_reason

    await db.flush()
    await db.refresh(coordinator)
    return coordinator
