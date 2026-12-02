"""
app/services/coordinator_service.py — Coordinator Student-Management Logic
========================================================================
Handles Coordinator operations on Students within their own college:
  - Listing students (all, pending, approved, rejected)
  - Approving student admission (records `admitted_by_id` audit link)
  - Rejecting/revoking student admission (with optional reason)
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import ApprovalStatus
from app.models.student import Student
from app.services.approval_helper import (
    get_owned_member,
    list_members_for_college,
    utc_now_naive,
)


async def get_college_students(
    db: AsyncSession,
    college_id: int,
    status_filter: ApprovalStatus | None = None,
) -> list[Student]:
    """Lists all students for `college_id`, optionally filtered by status."""
    return await list_members_for_college(
        db=db,
        model_cls=Student,
        college_id=college_id,
        status_filter=status_filter,
    )


async def approve_student(
    db: AsyncSession,
    college_id: int,
    coordinator_id: int,
    student_id: int,
) -> Student:
    """
    Approves (or re-approves) a Student for `college_id` and records which
    Coordinator admitted them in `admitted_by_id`.
    """
    student = await get_owned_member(
        db=db,
        model_cls=Student,
        member_id=student_id,
        college_id=college_id,
        role_label="Student",
    )

    student.status = ApprovalStatus.APPROVED
    student.approved_at = utc_now_naive()
    student.admitted_by_id = coordinator_id
    student.rejection_reason = None

    await db.flush()
    await db.refresh(student)
    return student


async def reject_student(
    db: AsyncSession,
    college_id: int,
    student_id: int,
    rejection_reason: str | None = None,
) -> Student:
    """Rejects or revokes a Student's admission within `college_id`."""
    student = await get_owned_member(
        db=db,
        model_cls=Student,
        member_id=student_id,
        college_id=college_id,
        role_label="Student",
    )

    student.status = ApprovalStatus.REJECTED
    student.rejection_reason = rejection_reason

    await db.flush()
    await db.refresh(student)
    return student
