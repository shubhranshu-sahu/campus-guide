"""
app/routers/coordinators.py — Coordinator Endpoints (Step 4)
============================================================
Protected endpoints for approved Coordinators (`Depends(get_current_coordinator)`).
Allows managing student admission requests within the coordinator's college.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_coordinator
from app.database import get_db
from app.models.coordinator import Coordinator
from app.models.enums import ApprovalStatus
from app.schemas.auth import ApprovalActionRequest
from app.schemas.coordinator import CoordinatorOut
from app.schemas.student import StudentOut
from app.services import coordinator_service

router = APIRouter(prefix="/coordinator", tags=["Coordinator"])


@router.get(
    "/me",
    response_model=CoordinatorOut,
    summary="Get authenticated Coordinator profile",
)
async def get_coordinator_profile(
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
):
    """Returns profile details of the logged-in Coordinator."""
    return current_coordinator


@router.get(
    "/students",
    response_model=list[StudentOut],
    summary="List students registered under this coordinator's college",
)
async def list_students(
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status: Annotated[
        ApprovalStatus | None,
        Query(description="Optional filter: pending | approved | rejected"),
    ] = None,
):
    """Lists all students under the coordinator's college."""
    return await coordinator_service.get_college_students(
        db=db,
        college_id=current_coordinator.college_id,
        status_filter=status,
    )


@router.patch(
    "/students/{student_id}/approve",
    response_model=StudentOut,
    summary="Approve or re-approve a student's admission",
)
async def approve_student(
    student_id: int,
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Approves student access and records `admitted_by_id` = current coordinator."""
    return await coordinator_service.approve_student(
        db=db,
        college_id=current_coordinator.college_id,
        coordinator_id=current_coordinator.id,
        student_id=student_id,
    )


@router.patch(
    "/students/{student_id}/reject",
    response_model=StudentOut,
    summary="Reject or revoke a student's admission",
)
async def reject_student(
    student_id: int,
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
    db: Annotated[AsyncSession, Depends(get_db)],
    body: ApprovalActionRequest | None = None,
):
    """Rejects a student request or revokes an admitted student's access."""
    reason = body.rejection_reason if body else None
    return await coordinator_service.reject_student(
        db=db,
        college_id=current_coordinator.college_id,
        student_id=student_id,
        rejection_reason=reason,
    )
