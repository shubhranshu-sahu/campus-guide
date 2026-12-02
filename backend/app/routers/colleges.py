"""
app/routers/colleges.py — College Admin & Public College Endpoints (Step 4)
===========================================================================
Includes:
  - Public endpoints (`/college/public/...`) used by registration forms
  - Protected endpoints (`/college/...`) guarded by `Depends(get_current_college)`
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_college
from app.database import get_db
from app.models.college import College
from app.models.enums import ApprovalStatus
from app.schemas.auth import ApprovalActionRequest
from app.schemas.college import CollegeOut, CollegePublicOut
from app.schemas.coordinator import CoordinatorOut
from app.services import college_service

router = APIRouter(prefix="/college", tags=["College Admin"])


# ── Public Routes (Used by Registration Page) ────────────────────────────────

@router.get(
    "/public/codes",
    response_model=list[CollegePublicOut],
    summary="List active college codes for registration dropdown",
)
async def public_list_college_codes(
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Public endpoint returning active colleges (`id`, `name`, `code`, `location`)."""
    return await college_service.get_public_college_codes(db=db)


@router.get(
    "/public/search",
    response_model=list[CollegePublicOut],
    summary="Search active colleges by name or code",
)
async def public_search_colleges(
    db: Annotated[AsyncSession, Depends(get_db)],
    q: Annotated[str | None, Query(description="Search text matching college name or code")] = None,
):
    """Public autocomplete search for active colleges."""
    return await college_service.search_public_colleges(db=db, query=q)


# ── Protected College Admin Routes ───────────────────────────────────────────

@router.get(
    "/me",
    response_model=CollegeOut,
    summary="Get authenticated College Admin profile",
)
async def get_college_profile(
    current_college: Annotated[College, Depends(get_current_college)],
):
    """Returns full profile of the currently logged-in College."""
    return current_college


@router.get(
    "/coordinators",
    response_model=list[CoordinatorOut],
    summary="List coordinators for this college",
)
async def list_coordinators(
    current_college: Annotated[College, Depends(get_current_college)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status: Annotated[
        ApprovalStatus | None,
        Query(description="Optional filter: pending | approved | rejected"),
    ] = None,
):
    """Lists all coordinators registered under the authenticated college."""
    return await college_service.get_college_coordinators(
        db=db,
        college_id=current_college.id,
        status_filter=status,
    )


@router.patch(
    "/coordinators/{coordinator_id}/approve",
    response_model=CoordinatorOut,
    summary="Approve or re-approve a coordinator",
)
async def approve_coordinator(
    coordinator_id: int,
    current_college: Annotated[College, Depends(get_current_college)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Grants portal access to a pending or previously rejected coordinator."""
    return await college_service.approve_coordinator(
        db=db,
        college_id=current_college.id,
        coordinator_id=coordinator_id,
    )


@router.patch(
    "/coordinators/{coordinator_id}/reject",
    response_model=CoordinatorOut,
    summary="Reject or revoke a coordinator",
)
async def reject_coordinator(
    coordinator_id: int,
    current_college: Annotated[College, Depends(get_current_college)],
    db: Annotated[AsyncSession, Depends(get_db)],
    body: ApprovalActionRequest | None = None,
):
    """Rejects a pending request or revokes an active coordinator's access."""
    reason = body.rejection_reason if body else None
    return await college_service.reject_coordinator(
        db=db,
        college_id=current_college.id,
        coordinator_id=coordinator_id,
        rejection_reason=reason,
    )
